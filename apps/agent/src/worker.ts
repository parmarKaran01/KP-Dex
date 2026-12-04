import { SPAWN_CHAT_QUEUE, type SpawnChatJob, createConnection, Worker } from "@repo/queue";
import { executeChat } from "..";
import { emit } from "./emit";

console.log("DB set:", !!process.env.DATABASE_URL, "Redis set:", !!process.env.REDIS_URL);

// This is a stub server to run it on render free server, will remove it once we have a proper backend service deployment
const port = Number(process.env.PORT) || 10000;

Bun.serve({
  port,
  fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/health") return new Response("ok");
    return new Response("agent worker running");
  },
});

const worker = new Worker<SpawnChatJob>(
  SPAWN_CHAT_QUEUE,
  async (job) => {
    // await updateChatStatus(job.data.chatId, "running");
    // await runAgentLoop(job.data); // your existing agent loop
    // await updateChatStatus(job.data.chatId, "done");
    console.log("worker got the job", job.id)
    await executeChat(job.data)
  },
  { connection: createConnection(), concurrency: 2 }
);

worker.on("failed", async (job, err) => {
  console.error("job failed", job?.id, err);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    // final failure — emit done so the SSE stream closes on the frontend
    try {
      await emit(job.data.runId, "done", {
        error: err?.message ?? "Run failed",
      });
    } catch (emitErr) {
      console.error("failed to emit done event", emitErr);
    }
    // await updateChatStatus(job.data.chatId, "failed");
  }
});

process.on("unhandledRejection", (e) => console.error("unhandledRejection", e));
process.on("uncaughtException", (e) => console.error("uncaughtException", e));

process.on("SIGTERM", async () => {
  await worker.close(); // lets the in-flight job finish
  process.exit(0);
});