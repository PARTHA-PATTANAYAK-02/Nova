import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import {
  chatWithNovaAI,
  polishPulseDraft,
  summarizePulseThread,
} from "../controllers/ai.controller.js";

const router = express.Router();

router.post("/chat", isAuthenticated, chatWithNovaAI);
router.post("/pulse/polish", isAuthenticated, polishPulseDraft);
router.post("/pulse/summarize", isAuthenticated, summarizePulseThread);

export default router;
