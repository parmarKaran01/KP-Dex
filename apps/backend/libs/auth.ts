import { betterAuth } from "better-auth";
import { pool } from "@repo/db";

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
  },
  database: pool,
  trustedOrigins: [
    "https://kp-dex-frontend.onrender.com",
    "http://localhost:5173",
  ],
  advanced: {
    useSecureCookies: true,
    defaultCookieAttributes: {
      sameSite: "none",
      secure: true,
      partitioned: true, // helps with third-party cookie blocking
    },
  },
});
