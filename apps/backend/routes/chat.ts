import { createSpawnChatQueue, Redis } from "@repo/queue";
import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { listInstallationRepos, type InstallationRepo } from "@repo/github";
import { pool } from "@repo/db";

const spawnChatQueue = createSpawnChatQueue();
const router = Router();

const githubConfig = {
  appId: process.env.GITHUB_APP_ID!,
  privateKey: process.env.GITHUB_APP_PRIVATE_KEY!.replace(/\\n/g, "\n"),
};

// Tiny in-memory cache so the repo picker doesn't hit GitHub on every open
const cache = new Map<string, { at: number; repos: InstallationRepo[] }>();
const TTL_MS = 60_000;

async function getRepos(installationId: string, fresh = false) {
  const hit = cache.get(installationId);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.repos;
  const repos = await listInstallationRepos(githubConfig, installationId);
  cache.set(installationId, { at: Date.now(), repos });
  return repos;
}

// GET /api/github/repos  (add ?fresh=1 to bypass the cache)
router.get("/github/repos", requireAuth, async (req, res) => {
  const { rows } = await pool.query<{ installation_id: string }>(
    `SELECT installation_id
     FROM github_installations
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 1`,
    [res.locals.user.id],
  );
  const installationId = rows[0]?.installation_id || null;
  if (!installationId)
    return res.status(404).json({ error: "GitHub app not installed" });

  const repos = await getRepos(installationId, req.query.fresh === "1");
  res.json(
    repos.map((r) => ({
      id: r.id,
      name: r.name,
      fullName: r.full_name,
      private: r.private,
      defaultBranch: r.default_branch,
    })),
  );
});

router.post("/chat/spawn-chat", requireAuth, async (req, res) => {
  const chatId = crypto.randomUUID();
  const runId = crypto.randomUUID();
  const { prompt, repoFullName } = req.body;

  if (!prompt || typeof prompt !== "string")
    return res.status(400).json({ error: "prompt is required" });
  if (
    !repoFullName ||
    typeof repoFullName !== "string" ||
    !/^[^/\s]+\/[^/\s]+$/.test(repoFullName)
  )
    return res.status(400).json({ error: "repoFullName is required" });

  const params = {
    chatId,
    userId: res.locals.user.id,
    prompt: prompt,
    repoFullName,
  };

  console.log("prompt", params);

  // persist the chat first, with status "queued"
  //   await db.insert(chats).values({ id: chatId, userId: req.user.id, status: "queued" });

  await spawnChatQueue.add(
    "spawn-chat",
    { chatId, userId: res.locals.user.id, prompt, runId: runId, repoFullName },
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
