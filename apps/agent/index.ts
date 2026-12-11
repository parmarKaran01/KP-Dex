import { OpenRouter } from "@openrouter/sdk";
import type { ChatMessages } from "@openrouter/sdk/models";
import { Sandbox } from "e2b";
import {
  createInstallationToken,
  getAppBotIdentity,
  listInstallationRepos,
  revokeInstallationToken,
} from "@repo/github";
import { pool } from "@repo/db";
import type { SpawnChatJob } from "@repo/queue";
import { AgentRun } from "./src/agent-run";
import { MAIN_TOOLS, SUBAGENT_TOOL } from "./src/utils";
import { emit } from "./src/emit";

if (!process.env.OPEN_ROUTER_API_KEY) {
  throw new Error("Set OPENROUTER_API_KEY in apps/agent/.env");
}

if (!process.env.E2B_API_KEY) {
  throw new Error("Set E2B_API_KEY in apps/agent/.env");
}

const { GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY_PATH } = process.env;

if (!GITHUB_APP_ID || !GITHUB_APP_PRIVATE_KEY_PATH) {
  throw new Error(
    "Set GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY_PATH in apps/agent/.env",
  );
}

const githubApp = {
  appId: GITHUB_APP_ID,
  privateKey: await Bun.file(GITHUB_APP_PRIVATE_KEY_PATH).text(),
};

export async function executeChat(data: SpawnChatJob) {
  const { runId, repoName } = data;
  emit(runId, "token", {
    text: {
      content: "Starting the Agent...",
    },
  });
  const response = await pool.query(
    `
    SELECT * from github_installations WHERE user_id = $1
    `,
    [data.userId],
  );
  console.log("UserDetails", response.rows[0]);
  console.log("JOB RECEIVED in worker", data);
  const userGithubInstallationId = response.rows[0].installation_id;
  if (!userGithubInstallationId) {
    //throw error here
  }

  if (!data.prompt) {
    //throw error here
  }

  const client = new OpenRouter({
    apiKey: process.env.OPEN_ROUTER_API_KEY,
    httpReferer: "", // Optional. Site URL for rankings on openrouter.ai.
    appTitle: "cloud-agent", // Optional. Site title for rankings on openrouter.ai.
  });

  emit(runId, "token", {
    text: {
      content: "Setting up the environment",
    },
  });

  // the job only carries the bare repo name; resolve its owner from the
  // installation's repo list so we have a full name to clone from
  console.log("Resolving repository...");
  const installRepos = await listInstallationRepos(
    githubApp,
    userGithubInstallationId,
  );
  const repo = installRepos.find((r) => r.name === repoName);
  if (!repo) {
    throw new Error(
      `Repository "${repoName}" is not accessible to the installation`,
    );
  }
  const repoUrl = `https://github.com/${repo.full_name}`;
  const repoPath = `/home/user/${repo.name}`;

  const memory: ChatMessages[] = [
    {
      role: "system",
      content: `You are a helpful coding agent, use bash tool to explore files before answering questions about them. the project that is mentioned is already cloned and this is the repo link ${repoUrl}.
      you already have access to the users repository so you can read content and create prs as well`,
    },
  ];

  console.log("Minting GitHub installation token...");
  const githubToken = await createInstallationToken(
    githubApp,
    userGithubInstallationId,
    { repo: repoName },
  );
  const botIdentity = await getAppBotIdentity(githubApp, githubToken.token);
  console.log(`GitHub token expires at ${githubToken.expiresAt}`);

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
    ].join(" && "),
  );

  console.log("cloning the repo");
  emit(runId, "token", {
    text: {
      content: "cloning the repo",
    },
  });
  //clone the repo in sandbox
  const cloneUrl = `https://x-access-token:${githubToken.token}@github.com/${repo.full_name}.git`;

  await sandbox.commands.run(`git clone --depth 1 ${cloneUrl} ${repoPath}`, {
    timeoutMs: 120_000,
  });

  // Strip the token from .git/config so it doesn't linger in the sandbox
  await sandbox.commands.run(
    `git -C ${repoPath} remote set-url origin ${repoUrl}.git`,
  );

  console.log("repo cloned");

  //push the user message in the memory array
  memory.push({
    role: "user",
    content: data.prompt,
  });

  const agent = new AgentRun({ client }, sandbox, repoPath, runId);

  //request to start the agent loop
  const mainAgentResponse = await agent.startAgent({
    tools: [SUBAGENT_TOOL, ...MAIN_TOOLS],
    messages: memory,
    maxIterations: 50,
    label: "main-agent",
  });

  emit(runId, "result", { text: toPlainText(mainAgentResponse) });
  emit(runId, "done", {});

  console.log("Agent response", mainAgentResponse);
  await sandbox.kill();
  await revokeInstallationToken(githubToken.token);
}

function toPlainText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === "object" && "text" in part
          ? String((part as { text: unknown }).text ?? "")
          : "",
      )
      .join("");
  }
  return content == null ? "" : String(content);
}
