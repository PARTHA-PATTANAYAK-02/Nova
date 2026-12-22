import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import { chatWithNovaAI } from "../controllers/ai.controller.js";

const router = express.Router();

router.post("/chat", isAuthenticated, chatWithNovaAI);

export default router;
