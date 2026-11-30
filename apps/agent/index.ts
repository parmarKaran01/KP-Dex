import { OpenRouter } from "@openrouter/sdk";
import type {
  ChatFunctionTool,
  ChatMessages,
  ChatToolCall,
} from "@openrouter/sdk/models";
import { Sandbox } from "e2b";
import { createInstallationToken, getAppBotIdentity, revokeInstallationToken } from "./github";

const MAX_TOKENS = 100_000;
const PINNED_MESSAGE_COUNT = 2;

if (!process.env.OPEN_ROUTER_API_KEY) {
  throw new Error("Set OPENROUTER_API_KEY in apps/agent/.env");
}

if (!process.env.E2B_API_KEY) {
  throw new Error("Set E2B_API_KEY in apps/agent/.env");
}

const { GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY_PATH, GITHUB_INSTALLATION_ID } =
  process.env;

if (!GITHUB_APP_ID || !GITHUB_APP_PRIVATE_KEY_PATH || !GITHUB_INSTALLATION_ID) {
  throw new Error(
    "Set GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY_PATH and GITHUB_INSTALLATION_ID in apps/agent/.env",
  );
}

const client = new OpenRouter({
  apiKey: process.env.OPEN_ROUTER_API_KEY,
  httpReferer: "", // Optional. Site URL for rankings on openrouter.ai.
  appTitle: "cloud-agent", // Optional. Site title for rankings on openrouter.ai.
});

const REPO_NAME = 'SM-Arts'
const REPO_URL =
  "https://github.com/parmarKaran01/SM-Arts";
const REPO_PATH = "/home/user/SM-Arts";
const PROMPT = `can you change the background to red and raise a pr for that in this repo ${REPO_URL}`;


const githubApp = {
    appId: GITHUB_APP_ID,
    privateKey: await Bun.file(GITHUB_APP_PRIVATE_KEY_PATH).text(),
  };

  console.log('Minting GitHub installation token...');
  const githubToken = await createInstallationToken(githubApp, GITHUB_INSTALLATION_ID, REPO_NAME);
  const botIdentity = await getAppBotIdentity(githubApp, githubToken.token);
  console.log(`GitHub token expires at ${githubToken.expiresAt}`);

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
const sandbox = await Sandbox.create({
    envs: { GITHUB_TOKEN: githubToken.token, GH_TOKEN: githubToken.token },
});
console.log("Sandbox started");


// read the token from the env at use time so it is never written into .git/config
await sandbox.commands.run(
    [
      `git config --global credential.helper '!f() { echo username=x-access-token; echo "password=$GITHUB_TOKEN"; }; f'`,
      `git config --global user.name '${botIdentity.name}'`,
      `git config --global user.email '${botIdentity.email}'`,
    ].join(' && '),
  );

console.log("cloning the repo");
//clone the repo in sandbox
const cloneUrl = `https://x-access-token:${githubToken.token}@github.com/parmarKaran01/${REPO_NAME}.git`;

await sandbox.commands.run(`git clone --depth 1 ${cloneUrl} ${REPO_PATH}`, {
  timeoutMs: 120_000,
});

// Strip the token from .git/config so it doesn't linger in the sandbox
await sandbox.commands.run(
  `git -C ${REPO_PATH} remote set-url origin https://github.com/parmarKaran01/${REPO_NAME}.git`
);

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

export async function summarizeMessages(messages: ChatMessages[]) {
  const pinned = messages.slice(0, PINNED_MESSAGE_COUNT);
  const history = messages.slice(PINNED_MESSAGE_COUNT);

  if (history.length === 0) {
    return;
  }

  console.log("Summarizing the messages..");

  const result = await client.chat.send({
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
      messages.push(await getToolCallResponse(tool));
    }
    if (contextTokens >= MAX_TOKENS) {
      summarizeMessages(messages);
      console.log(messages);
    }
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
await revokeInstallationToken(githubToken.token);