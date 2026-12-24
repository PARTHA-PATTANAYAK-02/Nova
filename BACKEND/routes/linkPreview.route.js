import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import { getLinkPreview } from "../controllers/linkPreview.controller.js";

const router = express.Router();

router.get("/", isAuthenticated, getLinkPreview);

export default router;
