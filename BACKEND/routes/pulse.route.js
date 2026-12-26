import express from "express";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import {
  createPulse,
  createPulseReply,
  deletePulse,
  deletePulseReply,
  editPulse,
  getPulseById,
  getPulseFeed,
  getSavedPulses,
  getTrendingPulseTags,
  getUserPulses,
  reportPulse,
  toggleBookmarkPulse,
  toggleLikePulse,
  toggleLikePulseReply,
  toggleMutePulseAuthor,
  togglePinPulse,
  toggleRepostPulse,
  voteOnPulsePoll,
} from "../controllers/pulse.controller.js";

const router = express.Router();

router.get("/", isAuthenticated, getPulseFeed);
router.post("/", isAuthenticated, createPulse);
router.get("/trending-tags", isAuthenticated, getTrendingPulseTags);
router.get("/saved", isAuthenticated, getSavedPulses);
router.post("/mute/:userId", isAuthenticated, toggleMutePulseAuthor);
router.get("/user/:id", isAuthenticated, getUserPulses);
router.get("/:id", isAuthenticated, getPulseById);
router.patch("/:id", isAuthenticated, editPulse);
router.delete("/:id", isAuthenticated, deletePulse);

router.post("/:id/like", isAuthenticated, toggleLikePulse);
router.post("/:id/repost", isAuthenticated, toggleRepostPulse);
router.post("/:id/bookmark", isAuthenticated, toggleBookmarkPulse);
router.post("/:id/pin", isAuthenticated, togglePinPulse);
router.post("/:id/report", isAuthenticated, reportPulse);
router.post("/:id/poll/vote", isAuthenticated, voteOnPulsePoll);

router.post("/:id/reply", isAuthenticated, createPulseReply);
router.post("/reply/:replyId/like", isAuthenticated, toggleLikePulseReply);
router.delete("/reply/:replyId", isAuthenticated, deletePulseReply);

export default router;
