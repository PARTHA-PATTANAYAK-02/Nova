import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import {
  createCapsule,
  deleteCapsule,
  getCapsules,
  openCapsule,
} from "../controllers/capsule.controller.js";

const router = express.Router();

router.get("/", isAuthenticated, getCapsules);
router.post("/", isAuthenticated, createCapsule);
router.post("/:id/open", isAuthenticated, openCapsule);
router.delete("/:id", isAuthenticated, deleteCapsule);

export default router;
