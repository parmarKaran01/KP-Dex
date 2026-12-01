import { pool } from "../libs/db";

export const createGithubInstallationService = async () => {
  const result = await pool.query(`CREATE TABLE IF NOT EXISTS github_installations (
        id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text, 
        user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        installation_id BIGINT NOT NULL,
        created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (user_id, installation_id)
        );
        
        CREATE INDEX IF NOT EXISTS github_installations_installation_id_idx
        ON github_installations (installation_id);
        `);

    console.log("result", result);
    return result
};
