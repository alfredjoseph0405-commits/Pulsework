import express from "express";
import aiRateLimit from "../middleware/ai-rate-limit.js";
import { authenticate } from "../middleware/auth.js";
import { generateResponse } from "../controllers/aiController.js";

const router = express.Router();

router.post("/generate", aiRateLimit, authenticate, generateResponse);

export default router;
