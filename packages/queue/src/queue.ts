import { Queue } from "bullmq";
import IORedis from "ioredis";

export const SPAWN_CHAT_QUEUE = "spawn-chat";

export type SpawnChatJob = {
  chatId: string;
  userId: string;
  prompt: string;
  runId: string;
  // repo name (without the owner) the user picked in the chat UI; GitHub's
  // token API accepts bare repo names for the `repositories` scope
  repoName: string;
};

// maxRetriesPerRequest: null is required by BullMQ workers
export const createConnection = () =>
  new IORedis(process.env.REDIS_URL!, { maxRetriesPerRequest: null });

export const createSpawnChatQueue = () =>
  new Queue<SpawnChatJob>(SPAWN_CHAT_QUEUE, {
    connection: createConnection(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: { age: 3600, count: 100 },
      removeOnFail: { age: 86400 },
    },
  });
