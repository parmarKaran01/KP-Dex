import { createSpawnChatQueue } from "@repo/queue";
import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";

const spawnChatQueue = createSpawnChatQueue();
const router = Router();

router.post("/chat/spawn-chat", requireAuth, async (req, res) => {
  const chatId = crypto.randomUUID();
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
    { chatId, userId: res.locals.user.id, prompt },
    { jobId: chatId },
  );

  res.status(202).json({ chatId });
});

export default router;
