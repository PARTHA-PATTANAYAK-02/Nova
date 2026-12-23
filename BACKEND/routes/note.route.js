import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import {
  deleteMyNote,
  getNotes,
  upsertNote,
} from "../controllers/note.controller.js";

const router = express.Router();

router.get("/", isAuthenticated, getNotes);
router.post("/", isAuthenticated, upsertNote);
router.delete("/", isAuthenticated, deleteMyNote);

export default router;
