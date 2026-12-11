import { Pool, PoolClient } from "pg";
import { validate as isUuid } from "uuid";
import { pool } from "./client";

type Role = "user" | "assistant" | "system" | "tool";
type Queryable = Pool | PoolClient;

// 1. Add entry to chats table (create if new, verify ownership if it exists)
export async function addChat(
  chatId: string,
  userId: string,
  title?: string,
  db: Queryable = pool,
) {
  if (!isUuid(chatId)) throw new Error("INVALID_CHAT_ID");

  const { rowCount } = await db.query(
    `INSERT INTO chats (id, user_id, title)
     VALUES ($1, $2, $3)
     ON CONFLICT (id) DO UPDATE
       SET updated_at = now()
       WHERE chats.user_id = EXCLUDED.user_id
     RETURNING id`,
    [chatId, userId, title ?? null],
  );

  if (rowCount === 0) throw new Error("FORBIDDEN"); // chat belongs to someone else
}

// 2. Add entry to messages table
export async function addMessage(
  params: {
    chatId: string;
    role: Role;
    content: unknown[];
    parentId?: string | null;
    status?: "streaming" | "complete" | "error" | "cancelled";
    model?: string;
    inputTokens?: number;
    outputTokens?: number;
    latencyMs?: number;
    finishReason?: string;
    metadata?: Record<string, unknown>;
    runId: string,
  },
  db: Queryable = pool,
) {
  const {
    chatId,
    role,
    content,
    parentId,
    status,
    model,
    inputTokens,
    outputTokens,
    latencyMs,
    finishReason,
    metadata,
  } = params;

  const { rows } = await db.query(
    `INSERT INTO messages
       (chat_id, parent_id, role, content, status, model,
        input_tokens, output_tokens, latency_ms, finish_reason, metadata)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $10, $11::jsonb)
     RETURNING id, seq, created_at`,
    [
      chatId,
      parentId ?? null,
      role,
      JSON.stringify(content),
      status ?? "complete",
      model ?? null,
      inputTokens ?? null,
      outputTokens ?? null,
      latencyMs ?? null,
      finishReason ?? null,
      JSON.stringify(metadata ?? {}),
    ],
  );

  return rows[0];
}

// 3. Both together, atomically
export async function addChatAndMessage(
  userId: string,
  chatId: string,
  runId: string,
  message: Parameters<typeof addMessage>[0],
  title?: string,
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await addChat(chatId, userId, title, client);
    const saved = await addMessage({ ...message, chatId, runId },client);
    await client.query("COMMIT");
    return saved;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
