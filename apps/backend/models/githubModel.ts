import { pool } from "@repo/db";

export const createGithubInstallationService = async () => {
  const result = await pool.query(`
    CREATE TABLE IF NOT EXISTS github_installations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL UNIQUE REFERENCES "user"(id) ON DELETE CASCADE,
  installation_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS github_installations_installation_id_idx
  ON github_installations (installation_id);
        `);

  console.log("result", result);
  return result;
};

export const github_installations_user_id_installation_id_key_migration =
  async () => {
    const result = await pool.query(`
    DELETE FROM github_installations a
    USING github_installations b
    WHERE a.user_id = b.user_id
    AND a.created_at < b.created_at;

    ALTER TABLE github_installations
    DROP CONSTRAINT github_installations_user_id_installation_id_key;

    ALTER TABLE github_installations
    ADD CONSTRAINT github_installations_user_id_key UNIQUE (user_id);

    ALTER TABLE github_installations
    ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();`);

    console.log("result", result);
    return result;
  };
