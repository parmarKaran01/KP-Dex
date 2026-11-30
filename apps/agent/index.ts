import { OpenRouter } from "@openrouter/sdk";
import type { ChatMessages, ChatToolCall } from "@openrouter/sdk/models";
import { Sandbox } from "e2b";

export const MAX_ITERATIONS = 10;

const client = new OpenRouter({
  apiKey: process.env.OPEN_ROUTER_API_KEY,
  httpReferer: "", // Optional. Site URL for rankings on openrouter.ai.
  appTitle: "cloud-agent", // Optional. Site title for rankings on openrouter.ai.
});

const REPO_URL = "https://github.com/parmarKaran01/ctw.git";
// const TODO_APP_PATH = resolve(import.meta.dir, "../../todo-app");
const REPO_PATH = "/home/user/ctw";
const PROMPT = `can you explain the project? ${REPO_URL}`;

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

const tools = [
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

export async function getToolCallResponse(
  toolCall: ChatToolCall,
): Promise<ChatMessages> {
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

async function callLLM() {
  const response = await client.chat.send({
    chatRequest: {
      model: "baidu/ernie-5.5-flash-preview:free",
      //   model: "particle-ai/particle-1:free",
      //   model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
      messages: memory,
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

  memory.push(choice.message);
  return response;
}

let iterations = 0;
let didMaxIterationsReached = false;

const startAgent = async () => {
  while (iterations < MAX_ITERATIONS) {
    iterations++;
    const response = await callLLM();
    const choice = response.choices[0];

    const toolCalls = choice?.message.toolCalls;

    if (!toolCalls || toolCalls.length === 0) {
      didMaxIterationsReached = true;
      break;
    }

    for (let tool of toolCalls) {
      memory.push(await getToolCallResponse(tool));
    }
  }

  if (didMaxIterationsReached) {
    console.warn("Max iterations reached");
  }

  console.log("Message", memory[memory.length - 1]?.content);
};

startAgent();
await sandbox.kill();
