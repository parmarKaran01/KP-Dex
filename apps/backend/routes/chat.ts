import { createSpawnChatQueue, Redis } from "@repo/queue";
import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";

const spawnChatQueue = createSpawnChatQueue();
const router = Router();

router.post("/chat/spawn-chat", requireAuth, async (req, res) => {
  const chatId = crypto.randomUUID();
  const runId = crypto.randomUUID();
  const { prompt } = req.body;

  const params = {
    chatId,
    userId: res.locals.user.id,
    prompt: prompt,
  };

  console.log("prompt", params);

  // persist the chat first, with status "queued"
  //   await db.insert(chats).values({ id: chatId, userId: req.user.id, status: "queued" });

  await spawnChatQueue.add(
    "spawn-chat",
    { chatId, userId: res.locals.user.id, prompt, runId: runId },
    { jobId: chatId },
  );

  res.status(202).json({ chatId, runId });
});


router.get("/runs/:id/stream", requireAuth, async (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();

  const sub = new Redis(process.env.REDIS_URL!);
  let lastId = (req.headers["last-event-id"] as string) || "0";
  let open = true;
  let cleaned = false;
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const cleanup = () => {
    open = false;
    if (cleaned) return;
    cleaned = true;
    if (heartbeat) clearInterval(heartbeat);
    try {
      sub.disconnect();
    } catch {
      // already disconnected
    }
    if (!res.writableEnded) res.end();
  };

  res.on("close", cleanup);

  heartbeat = setInterval(() => {
    if (open && !res.writableEnded) res.write(": ping\n\n");
  }, 15000);

  try {
    while (open) {
      const result = await sub.xread(
        "BLOCK",
        10000,
        "STREAMS",
        `run:${req.params.id}:events`,
        lastId,
      );
      if (!result || !open) continue;
      const entries = result[0]?.[1];
      if (!entries) continue;
      for (const [id, fields] of entries) {
        if (!open) break;
        const [, type, , data] = fields;
        res.write(`id: ${id}\nevent: ${type}\ndata: ${data}\n\n`);
        lastId = id;
        if (type === "done") {
          open = false;
          break;
        }
      }
    }
  } catch {
    // client disconnected or redis dropped mid-read; stream just ends
  } finally {
    cleanup();
  }
});

export default router;
