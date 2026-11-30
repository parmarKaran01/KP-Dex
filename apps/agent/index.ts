import { OpenRouter } from "@openrouter/sdk";
import type {
  ChatFunctionTool,
  ChatMessages,
  ChatToolCall,
} from "@openrouter/sdk/models";
import { Sandbox } from "e2b";

const client = new OpenRouter({
  apiKey: process.env.OPEN_ROUTER_API_KEY,
  httpReferer: "", // Optional. Site URL for rankings on openrouter.ai.
  appTitle: "cloud-agent", // Optional. Site title for rankings on openrouter.ai.
});

const REPO_URL =
  "https://github.com/parmarKaran01/Apple-Watch-Studio-Clone.git";
const REPO_PATH = "/home/user/Apple-Watch-Studio-Clone";
const PROMPT = `can you explain the project using subAgents? ${REPO_URL}`;

const memory: ChatMessages[] = [
  {
    role: "system",
    content:
      "You are a helpful coding agent, use bash tool to explore files before answering questions about them. the project that is mentioned is already cloned",
  },
  {
    role: "user",
    content: PROMPT,
  },
];

console.log("Starting the sandbox");
const sandbox = await Sandbox.create();
console.log("Sandbox started");

console.log("cloning the repo");
//clone the repo in sandbox
await sandbox.commands.run(`git clone --depth 1 ${REPO_URL}`, {
  timeoutMs: 120_000,
});

console.log("repo cloned");

export async function runBash(command: string) {
  const result = await sandbox.commands.run(command, { cwd: REPO_PATH });
  return {
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.exitCode,
  };
}

export async function runSubAgent(task: string) {
  const messages: ChatMessages[] = [
    {
      role: "system",
      content: `You are a subagent of a  coding agent, running inside a sandbox, You have been given a specific task perform that task efficiently. You do not have access to any other parent context. Use the bash tool to get whatever required information that is need to complete the task, the current working directory is ${REPO_PATH}`,
    },
    {
      role: "user",
      content: task,
    },
  ];
  const result = await startAgent({
    messages,
    maxIterations: 50,
    tools: mainTools,
    label: "sub-agent",
  });
  console.log("[Sub agent] done");
  return result ?? "Sub agent is not able to do the task";
}

const mainTools = [
  {
    type: "function",
    function: {
      name: "bash",
      description:
        "Run a bash command and return its stdout, stderr and exit code",
      parameters: {
        type: "object",
        properties: {
          command: {
            type: "string",
          },
        },
        required: ["command"],
      },
    },
  },
];

const subAgentTool = {
  type: "function",
  function: {
    name: "sub_agent",
    description:
      "use this when you need to delegate a difficult  self sustained task like (multistep analysis, deep investigation, tracing logic across files) to a sub agent. The SubAgent has its own fresh context and the same set of tools available except the sub_agent tool. Returns the subgents final report",
    parameters: {
      type: "object",
      properties: {
        task: {
          type: "string",
        },
      },
      required: ["task"],
    },
  },
};

export async function getToolCallResponse(
  toolCall: ChatToolCall,
): Promise<ChatMessages> {
  if (toolCall.type == "function" && toolCall.function.name === "sub_agent") {
    const { task } = JSON.parse(toolCall.function.arguments);
    console.log("starting subagent with task", task);
    const result = await runSubAgent(task);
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
    }, 5000);
    if (toolCall.type == "function" && toolCall.function.name === "bash") {
      const { command } = JSON.parse(toolCall.function.arguments);
      console.log("Command", command);
      const result = await runBash(command);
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

async function startAgent({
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
  let didMaxIterationsReached = false;
  while (iterations < maxIterations) {
    iterations++;
    const response = await client.chat.send({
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
    const choice = response.choices[0];
    if (!choice) {
      throw new Error("Expected the model to return a choice");
    }

    messages.push(choice.message);

    const toolCalls = choice?.message.toolCalls;

    if (!toolCalls || toolCalls.length === 0) {
      didMaxIterationsReached = true;
      break;
    }

    for (let tool of toolCalls) {
      messages.push(await getToolCallResponse(tool));
    }
  }

  if (didMaxIterationsReached) {
    console.warn("Max iterations reached");
  }

  return messages[messages.length - 1]?.content;
}

const mainAgentResponse = await startAgent({
  tools: [subAgentTool, ...mainTools],
  messages: memory,
  maxIterations: 50,
  label: "main-agent",
});


console.log("Agent response", mainAgentResponse);
await sandbox.kill();
