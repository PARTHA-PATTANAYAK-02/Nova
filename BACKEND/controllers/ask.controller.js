import mongoose from "mongoose";
import { Ask } from "../models/ask.model.js";
import { User } from "../models/user.model.js";
import { Pulse } from "../models/pulse.model.js";
import { Notification } from "../models/notification.model.js";
import { io } from "../socket/socket.js";
import { createAndEmitNotification } from "../utils/notifications.js";

const USER_SELECT = "username fullName profilePicture";
const RATE_WINDOW_MS = 60 * 60 * 1000;
const MAX_ASKS_PER_HOUR = 15;
const askRateMap = new Map();

function checkAskRateLimit(userId) {
  const key = String(userId);
  const now = Date.now();
  const timestamps = (askRateMap.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= MAX_ASKS_PER_HOUR) {
    askRateMap.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  askRateMap.set(key, timestamps);
  return true;
}

// Strict anonymity serializer: NEVER leak sender when isAnonymous === true
function serializeAsk(doc) {
  return {
    _id: doc._id,
    recipient: doc.recipient,
    sender: doc.isAnonymous ? null : doc.sender || null,
    question: doc.question,
    answer: doc.answer || "",
    isAnonymous: Boolean(doc.isAnonymous),
    status: doc.status,
    pulseId: doc.pulseId || null,
    answeredAt: doc.answeredAt || null,
    createdAt: doc.createdAt,
  };
}

/* ══════════════ ASK A QUESTION (PUBLIC OR ANONYMOUS) ══════════════ */
export const createAsk = async (req, res) => {
  try {
    const senderId = req.id;
    const recipientId = String(req.params.userId || "").trim();
    const question = String(req.body?.question || "").trim();
    const isAnonymous = req.body?.isAnonymous !== false;

    if (!mongoose.Types.ObjectId.isValid(recipientId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }
    if (recipientId === String(senderId)) {
      return res.status(400).json({ success: false, message: "You cannot ask yourself a question." });
    }
    if (question.length < 3) {
      return res.status(400).json({ success: false, message: "Write a slightly longer question." });
    }
    if (question.length > 300) {
      return res.status(400).json({ success: false, message: "Question must be 300 characters or less." });
    }
    if (!checkAskRateLimit(senderId)) {
      return res.status(429).json({
        success: false,
        message: "You're asking too fast. Please wait a bit.",
      });
    }

    const recipient = await User.findById(recipientId)
      .select("allowAsk blockedUsers username")
      .lean();
    if (!recipient) {
      return res.status(404).json({ success: false, message: "User not found." });
    }
    if (recipient.allowAsk === false) {
      return res.status(403).json({
        success: false,
        message: `@${recipient.username || "This user"} has turned off Ask questions.`,
      });
    }
    if ((recipient.blockedUsers || []).some((id) => String(id) === String(senderId))) {
      return res.status(403).json({ success: false, message: "Unable to send question." });
    }

    const ask = await Ask.create({
      recipient: recipientId,
      sender: senderId,
      question,
      isAnonymous,
      status: "pending",
    });

    createAndEmitNotification({
      recipient: recipientId,
      actor: senderId,
      type: "ask_received",
      askId: ask._id,
      anonymous: isAnonymous,
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: isAnonymous ? "Anonymous question sent!" : "Question sent!",
    });
  } catch (error) {
    console.error("createAsk error:", error);
    return res.status(500).json({ success: false, message: "Unable to send question." });
  }
};

/* ══════════════ OWNER'S PRIVATE ASK INBOX ══════════════ */
export const getMyAskInbox = async (req, res) => {
  try {
    const userId = req.id;
    const status = String(req.query.status || "pending").toLowerCase();
    const filter = {
      recipient: userId,
      ...(status === "answered" || status === "pending" ? { status } : {}),
    };

    const [docs, pendingCount, me] = await Promise.all([
      Ask.find(filter)
        .sort({ createdAt: -1 })
        .limit(80)
        .populate("sender", USER_SELECT)
        .lean(),
      Ask.countDocuments({ recipient: userId, status: "pending" }),
      User.findById(userId).select("allowAsk username").lean(),
    ]);

    return res.status(200).json({
      success: true,
      asks: docs.map(serializeAsk),
      pendingCount,
      allowAsk: me?.allowAsk !== false,
      username: me?.username || "",
    });
  } catch (error) {
    console.error("getMyAskInbox error:", error);
    return res.status(500).json({ success: false, message: "Unable to load Ask inbox." });
  }
};

/* ══════════════ ANSWER QUESTION (+ OPTIONAL PUBLISH AS PULSE Q&A CARD) ══════════════ */
export const answerAsk = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.id;
    const answer = String(req.body?.answer || "").trim();
    const shareToPulse = req.body?.shareToPulse !== false;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid question ID." });
    }
    if (!answer) {
      return res.status(400).json({ success: false, message: "Write an answer first." });
    }
    if (answer.length > 1000) {
      return res.status(400).json({ success: false, message: "Answer must be 1,000 characters or less." });
    }

    const ask = await Ask.findById(id).populate("sender", USER_SELECT);
    if (!ask) {
      return res.status(404).json({ success: false, message: "Question not found." });
    }
    if (String(ask.recipient) !== String(userId)) {
      return res.status(403).json({ success: false, message: "Only the recipient can answer this question." });
    }

    let createdPulse = null;
    if (shareToPulse && !ask.pulseId) {
      const pulseType = answer.length > 500 ? "discussion" : "thought";
      createdPulse = await Pulse.create({
        author: userId,
        type: pulseType,
        content: answer,
        topic: "general",
        hashtags: ["ama"],
        askCard: {
          question: ask.question,
          isAnonymous: Boolean(ask.isAnonymous),
          askerUsername: ask.isAnonymous ? "" : ask.sender?.username || "",
        },
      });
      await createdPulse.populate("author", USER_SELECT);
      io.emit("newPulse", createdPulse);
      ask.pulseId = createdPulse._id;
    }

    ask.answer = answer;
    ask.status = "answered";
    ask.answeredAt = new Date();
    await ask.save();

    // Notify the asker only if it was a public (non-anonymous) question
    if (!ask.isAnonymous && ask.sender?._id && String(ask.sender._id) !== String(userId)) {
      createAndEmitNotification({
        recipient: ask.sender._id,
        actor: userId,
        type: "ask_answered",
        pulseId: ask.pulseId || undefined,
        askId: ask._id,
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      message: createdPulse ? "Answered & shared to Nova Pulse!" : "Answer saved!",
      ask: serializeAsk(ask),
      pulse: createdPulse,
    });
  } catch (error) {
    console.error("answerAsk error:", error);
    return res.status(500).json({ success: false, message: "Unable to publish answer." });
  }
};

/* ══════════════ DELETE / IGNORE QUESTION ══════════════ */
export const deleteAsk = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid question ID." });
    }
    const ask = await Ask.findById(id);
    if (!ask) return res.status(404).json({ success: false, message: "Question not found." });
    if (String(ask.recipient) !== String(req.id)) {
      return res.status(403).json({ success: false, message: "Not authorized." });
    }

    await Promise.all([
      Ask.deleteOne({ _id: ask._id }),
      Notification.deleteMany({ askId: ask._id }),
    ]);

    return res.status(200).json({ success: true, message: "Question removed." });
  } catch (error) {
    console.error("deleteAsk error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete question." });
  }
};

/* ══════════════ TOGGLE ACCEPTING QUESTIONS ══════════════ */
export const toggleAllowAsk = async (req, res) => {
  try {
    const me = await User.findById(req.id).select("allowAsk");
    if (!me) return res.status(404).json({ success: false, message: "User not found." });

    const next = me.allowAsk === false ? true : false;
    me.allowAsk = next;
    await me.save();

    return res.status(200).json({
      success: true,
      allowAsk: next,
      message: next ? "Ask box turned on!" : "Ask box paused.",
    });
  } catch (error) {
    console.error("toggleAllowAsk error:", error);
    return res.status(500).json({ success: false, message: "Unable to update Ask setting." });
  }
};
