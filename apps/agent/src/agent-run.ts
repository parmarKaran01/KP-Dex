import type {
  ChatFunctionTool,
  ChatMessages,
  ChatToolCall,
} from "@openrouter/sdk/models";
import type Sandbox from "e2b";
import { MAIN_TOOLS } from "./utils";
import type { OpenRouter } from "@openrouter/sdk";
import { CommandExitError } from "e2b";
import { emit } from "./emit";

const MAX_TOKENS = 100_000;
const PINNED_MESSAGE_COUNT = 2;

export class AgentRun {
  constructor(
    private readonly deps: { client: OpenRouter },
    private readonly sandbox: Sandbox,
    private readonly repoPath: string,
    private readonly runId: string,
  ) {}
  async runBash(command: string) {
    try {
      const result = await this.sandbox.commands.run(command, {
        cwd: this.repoPath,
      });
      return {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
      };
    } catch (err) {
      if (err instanceof CommandExitError) {
        return {
          exitCode: err.exitCode,
          stdout: err.stdout,
          stderr: err.stderr,
        };
      }
      throw err;
    }
  }

  async getToolCallResponse(toolCall: ChatToolCall): Promise<ChatMessages> {
    if (toolCall.type == "function" && toolCall.function.name === "sub_agent") {
      const { task } = JSON.parse(toolCall.function.arguments);
      console.log("starting subagent with task", task);

      const result = await this.runSubAgent(task);
      await emit(this.runId, "tool_result", { output: result });
      return {
        role: "tool",
        toolCallId: toolCall.id,
        content: JSON.stringify(result),
      };
    }
    let resolved = false;

    return new Promise(async (resolve) => {
      let timer = setTimeout(() => {
        if (!resolved) {
          resolve({
            role: "tool",
            toolCallId: toolCall.id,
            content: JSON.stringify({
              stderr: "Timeout while executing the tool",
              stdout: "",
              exitCode: 0,
            }),
          });
        }
      }, 20000);
      if (toolCall.type == "function" && toolCall.function.name === "bash") {
        const { command } = JSON.parse(toolCall.function.arguments);
        console.log("Command", command);
        const result = await this.runBash(command);
        resolved = true;
        clearTimeout(timer);
        resolve({
          role: "tool",
          toolCallId: toolCall.id,
          content: JSON.stringify(result),
        });
      }

      return {
        role: "tool",
        toolCallId: toolCall.id,
        content: JSON.stringify({
          stderr: "No tool Call found",
          stdout: "",
          exitCode: 0,
        }),
      };
    });
  }

  async runSubAgent(task: string) {
    const messages: ChatMessages[] = [
      {
        role: "system",
        content: `You are a subagent of a  coding agent, running inside a sandbox, You have been given a specific task perform that task efficiently. You do not have access to any other parent context. Use the bash tool to get whatever required information that is need to complete the task, the current working directory is ${this.repoPath}`,
      },
      {
        role: "user",
        content: task,
      },
    ];
    const result = await this.startAgent({
      messages,
      maxIterations: 50,
      tools: MAIN_TOOLS,
      label: "sub-agent",
    });
    console.log("[Sub agent] done");
    return result ?? "Sub agent is not able to do the task";
  }

  async summarizeMessages(messages: ChatMessages[]) {
    const pinned = messages.slice(0, PINNED_MESSAGE_COUNT);
    const history = messages.slice(PINNED_MESSAGE_COUNT);

    if (history.length === 0) {
      return;
    }

    console.log("Summarizing the messages..");

    const result = await this.deps.client.chat.send({
      chatRequest: {
        model: "google/gemini-3-flash-preview",
        // model: "particle-ai/particle-1:free",
        //   model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
        messages: [
          {
            role: "system",
            content:
              "You compress the working history of a coding agent so that it can continue its task. Write a concise but complete summary of what has been done till now",
          },
          {
            role: "user",
            content: `Original Message: ${JSON.stringify(pinned[1]?.content)} \n History to summarize: ${JSON.stringify(history)} `,
          },
        ],
        stream: false,
      },
    });
    if (!("choices" in result)) {
      throw new Error("Expected a non streaming response");
    }

    const summary = result.choices[0]?.message.content;

    if (!summary) {
      throw new Error("Expected the model to return a summary");
    }

    messages.splice(PINNED_MESSAGE_COUNT, history.length, {
      role: "user",
      content: `Summary of your progress so far (earlier messages were compacted to save context):\n\n${typeof summary === "string" ? summary : JSON.stringify(summary)}\n\nContinue the task from here.`,
    });
  }

  async startAgent({
    tools,
    messages,
    maxIterations,
    label,
  }: {
    tools: ChatFunctionTool[];
    messages: ChatMessages[];
    maxIterations: number;
    label: string;
  }) {
    let iterations = 0;
    while (iterations < maxIterations) {
      iterations++;
      const response = await this.deps.client.chat.send({
        chatRequest: {
          model: "google/gemini-3-flash-preview",
          //   model: "particle-ai/particle-1:free",
          //   model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
          messages: messages,
          tools: tools,
          stream: false,
        },
      });

      if (!("choices" in response)) {
        throw new Error("Expected a non streaming response");
      }

      const contextTokens =
        (response.usage?.promptTokens ?? 0) +
        (response.usage?.completionTokens ?? 0);
      console.log(
        `[${label}] Iteration ${iterations}: context ${contextTokens} tokens`,
      );
      const choice = response.choices[0];
      if (!choice) {
        throw new Error("Expected the model to return a choice");
      }

      messages.push(choice.message);

      const toolCalls = choice?.message.toolCalls;

      if (!toolCalls || toolCalls.length === 0) {
        break;
      }

      for (let tool of toolCalls) {
        if (tool.type === "function") {
          await emit(this.runId, "tool_call", {
            name: tool.function.name,
            args: tool.function.arguments,
          });
          const toolCallResult = await this.getToolCallResponse(tool);
          await emit(this.runId, "tool_result", {
            name: tool.function.name,
            output: toolCallResult,
          });
          messages.push(toolCallResult);
        }
      }
      if (contextTokens >= MAX_TOKENS) {
        this.summarizeMessages(messages);
        console.log(messages);
      }
    }

    return messages[messages.length - 1]?.content;
  }
}
