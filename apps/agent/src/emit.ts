import { Redis } from "@repo/queue";

const redis = new Redis(process.env.REDIS_URL!);
export async function emit(runId: string, type: string, data: unknown) {
  await redis.xadd(
    `run:${runId}:events`,
    "MAXLEN",
    "~",
    5000,
    "*",
    "type",
    type,
    "data",
    JSON.stringify(data),
  );
}
