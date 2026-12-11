import express, {
  type Request,
  type Response,
  type NextFunction,
  type Express,
} from "express";
import { auth } from "./libs/auth";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import cors from "cors";
import { requireAuth } from "./middlewares/requireAuth";
import router from "./routes/chat";
import {pool} from "@repo/db";
import { createTables } from "./models/chatModel";
const app: Express = express();

app.set("trust proxy", 1); // Render terminates TLS at its proxy

app.use(
  cors({
    origin: ["https://kp-dex-frontend.onrender.com", "http://localhost:5173"],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.all("/api/auth/{*splat}", toNodeHandler(auth));
app.use(express.json());

const port = process.env.PORT || 8080;

app.use("/api", router);

app.get(
  "/api",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json({
        message: "Hurray!! we create our first server on bun js",
        success: true,
      });
    } catch (error: unknown) {
      next(new Error((error as Error).message));
    }
  },
);

app.get(
  "/api/github/callback",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    if (!session) return res.redirect(`${process.env.FRONTEND_URL}/chat`);
    const { code, installation_id } = req.query;
    console.log("BODY", {
      code,
      installation_id,
    });
    const userId = session.user.id;
    const result = await pool.query(
      `INSERT INTO github_installations (user_id, installation_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id)
       DO UPDATE SET installation_id = EXCLUDED.installation_id,
                     updated_at = now()
       RETURNING *`,
      [userId, installation_id],
    );
    console.log("result", result.rows);

    res.redirect(`${process.env.FRONTEND_URL}/?github=connected`);
  },
);

app.get("/api/user", requireAuth, async (req: Request, res: Response) => {
  const result = await pool.query(
    `SELECT * FROM github_installations WHERE user_id = $1`,
    [res.locals.user.id],
  );
  console.log("rows", result.rows);
  res.json({
    user: res.locals.user,
  });
});

// app.get('/api/internal/execute-sql', async(req , res) => {
//   await createTables()
//   res.json({
//     "response": "ok"
//   })
// })

app.listen(port, () => {
  console.log(`Server is up and running on port ${port}`);
});
