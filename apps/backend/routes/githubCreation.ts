import { Router } from "express";
import { createGithubInstallationService, github_installations_user_id_installation_id_key_migration } from "../models/githubModel";

const router = Router();

router.get("/internal/execute-sql", github_installations_user_id_installation_id_key_migration);

export default router;