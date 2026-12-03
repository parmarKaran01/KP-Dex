import { SPAWN_CHAT_QUEUE, type SpawnChatJob, createConnection, Worker } from "@repo/queue";
import {pool} from '@repo/db'
import { executeChat } from "..";

console.log("DB set:", !!process.env.DATABASE_URL, "Redis set:", !!process.env.REDIS_URL);

const worker = new Worker<SpawnChatJob>(
  SPAWN_CHAT_QUEUE,
  async (job) => {
    // await updateChatStatus(job.data.chatId, "running");
    // await runAgentLoop(job.data); // your existing agent loop
    // await updateChatStatus(job.data.chatId, "done");
    await executeChat(job.data)
  },
  { connection: createConnection(), concurrency: 2 }
);

worker.on("failed", (job, err) => {
  console.error("job failed", job?.id, err);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    // updateChatStatus(job.data.chatId, "failed");
  }
});

process.on("SIGTERM", async () => {
  await worker.close(); // lets the in-flight job finish
  process.exit(0);
});