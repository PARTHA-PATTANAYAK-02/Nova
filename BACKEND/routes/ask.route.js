import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import {
  answerAsk,
  createAsk,
  deleteAsk,
  getMyAskInbox,
  toggleAllowAsk,
} from "../controllers/ask.controller.js";

const router = express.Router();

router.get("/inbox", isAuthenticated, getMyAskInbox);
router.patch("/settings/toggle", isAuthenticated, toggleAllowAsk);
router.post("/:userId", isAuthenticated, createAsk);
router.post("/:id/answer", isAuthenticated, answerAsk);
router.delete("/:id", isAuthenticated, deleteAsk);

export default router;
