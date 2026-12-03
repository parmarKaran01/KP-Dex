import { Pool } from "pg";


export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
  max: 10,
});

pool.on("connect", () => {
    console.log("DB connected")
})

pool.on("error", (err) => {
  console.error("Unexpected PostgreSQL error", err);
});