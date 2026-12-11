import { pool } from "@repo/db";

export async function createTables() {
  await pool.query(`
      CREATE TABLE IF NOT EXISTS chats (
        id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id     UUID NOT NULL,
        title       TEXT,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        deleted_at  TIMESTAMPTZ
      );
  
      CREATE INDEX IF NOT EXISTS idx_chats_user_updated
        ON chats (user_id, updated_at DESC);
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS messages (
          id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          chat_id        UUID NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
          seq            BIGINT GENERATED ALWAYS AS IDENTITY,
          parent_id      UUID REFERENCES messages(id) ON DELETE SET NULL,
          role           TEXT NOT NULL
                           CHECK (role IN ('user', 'assistant', 'system', 'tool')),
          content        JSONB NOT NULL DEFAULT '[]'::jsonb,
          status         TEXT NOT NULL DEFAULT 'complete'
                           CHECK (status IN ('streaming', 'complete', 'error', 'cancelled')),
          model          TEXT,
          input_tokens   INTEGER,
          output_tokens  INTEGER,
          latency_ms     INTEGER,
          finish_reason  TEXT,
          error          JSONB,
          metadata       JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
        );
    
        CREATE INDEX IF NOT EXISTS idx_messages_chat_seq
          ON messages (chat_id, seq);
      `);
}
