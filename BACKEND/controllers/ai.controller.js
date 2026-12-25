import { User } from "../models/user.model.js";
import { Pulse } from "../models/pulse.model.js";
import { PulseReply } from "../models/pulseReply.model.js";
import {
  chatWithNovaAIGemini,
  polishPulseTextGemini,
  summarizePulseThreadGemini,
} from "../services/novaAi.service.js";
import mongoose from "mongoose";

// Cache AI Pulse summaries in memory (30 min TTL, keyed by pulseId + replyCount)
const summaryCache = new Map();
const SUMMARY_TTL_MS = 30 * 60 * 1000;
const MAX_SUMMARY_CACHE = 100;

// Simple per-user sliding-window rate limiter (protects free Gemini quota)
const RATE_LIMIT_MAX = 25;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const userRequestLog = new Map();

function checkRateLimit(userId) {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const key = String(userId);

  const timestamps = (userRequestLog.get(key) || []).filter((t) => t > cutoff);

  if (timestamps.length >= RATE_LIMIT_MAX) {
    const oldestInWindow = timestamps[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldestInWindow + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  timestamps.push(now);
  userRequestLog.set(key, timestamps);

  // Light opportunistic cleanup so the Map never grows unbounded
  if (userRequestLog.size > 500) {
    for (const [k, list] of userRequestLog.entries()) {
      const fresh = list.filter((t) => t > cutoff);
      if (fresh.length === 0) userRequestLog.delete(k);
      else userRequestLog.set(k, fresh);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, RATE_LIMIT_MAX - timestamps.length),
    retryAfterSec: 0,
  };
}

export const chatWithNovaAI = async (req, res) => {
  try {
    const userId = req.id;
    const { message, history = [] } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message cannot be empty.",
      });
    }

    if (message.trim().length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Message is too long (max 1000 characters).",
      });
    }

    const rate = checkRateLimit(userId);
    if (!rate.allowed) {
      const mins = Math.ceil(rate.retryAfterSec / 60);
      return res.status(429).json({
        success: false,
        message: `You've hit the hourly Nova AI limit (${RATE_LIMIT_MAX} messages/hr). Try again in ~${mins} min.`,
        retryAfterSec: rate.retryAfterSec,
      });
    }

    const userDoc = await User.findById(userId)
      .select("username fullName")
      .lean();

    const { reply, model } = await chatWithNovaAIGemini({
      message: message.trim(),
      history,
      userContext: {
        username: userDoc?.username || "",
        fullName: userDoc?.fullName || "",
      },
    });

    return res.status(200).json({
      success: true,
      reply,
      model,
      remaining: rate.remaining,
    });
  } catch (err) {
    console.error("Nova AI chat error:", err?.message || err);
    const status = err?.statusCode || 500;
    return res.status(status).json({
      success: false,
      message:
        status === 503
          ? "Nova AI is not configured on this server yet."
          : "Nova AI couldn't respond right now. Please try again in a moment.",
    });
  }
};

/* ══════════════ PULSE AI: POLISH COMPOSER DRAFT ══════════════ */
export const polishPulseDraft = async (req, res) => {
  try {
    const mode = req.body?.mode === "discussion" ? "discussion" : "thought";
    const maxLen = mode === "discussion" ? 2000 : 500;
    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";

    if (rawText.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Write at least a short sentence before polishing.",
      });
    }
    if (rawText.length > maxLen) {
      return res.status(400).json({
        success: false,
        message: `Text is too long (max ${maxLen} characters).`,
      });
    }

    const rate = checkRateLimit(req.id);
    if (!rate.allowed) {
      const mins = Math.ceil(rate.retryAfterSec / 60);
      return res.status(429).json({
        success: false,
        message: `Hourly Nova AI limit reached (${RATE_LIMIT_MAX}/hr). Try again in ~${mins} min.`,
      });
    }

    const { polished, model } = await polishPulseTextGemini({ text: rawText, mode });
    return res.status(200).json({
      success: true,
      polished,
      model,
      remaining: rate.remaining,
    });
  } catch (err) {
    console.error("polishPulseDraft error:", err?.message || err);
    const status = err?.statusCode || 500;
    return res.status(status).json({
      success: false,
      message:
        status === 503
          ? "Nova AI is not configured on this server yet."
          : "Couldn't polish your draft right now.",
    });
  }
};

/* ══════════════ PULSE AI: SUMMARIZE THREAD ══════════════ */
export const summarizePulseThread = async (req, res) => {
  try {
    const pulseId = String(req.body?.pulseId || "").trim();
    if (!mongoose.Types.ObjectId.isValid(pulseId)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }

    const pulse = await Pulse.findById(pulseId)
      .populate("author", "username fullName")
      .lean();
    if (!pulse) {
      return res.status(404).json({ success: false, message: "Pulse not found." });
    }

    const cacheKey = `${pulseId}:${pulse.replyCount || 0}`;
    const cached = summaryCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return res.status(200).json({
        success: true,
        summary: cached.summary,
        cached: true,
      });
    }

    const rate = checkRateLimit(req.id);
    if (!rate.allowed) {
      const mins = Math.ceil(rate.retryAfterSec / 60);
      return res.status(429).json({
        success: false,
        message: `Hourly Nova AI limit reached (${RATE_LIMIT_MAX}/hr). Try again in ~${mins} min.`,
      });
    }

    const replies = await PulseReply.find({ pulse: pulseId })
      .sort({ createdAt: 1 })
      .limit(25)
      .populate("author", "username")
      .lean();

    const { summary, model } = await summarizePulseThreadGemini({ pulse, replies });

    if (summaryCache.size >= MAX_SUMMARY_CACHE) {
      const oldestKey = summaryCache.keys().next().value;
      if (oldestKey) summaryCache.delete(oldestKey);
    }
    summaryCache.set(cacheKey, { summary, expiresAt: Date.now() + SUMMARY_TTL_MS });

    return res.status(200).json({
      success: true,
      summary,
      model,
      remaining: rate.remaining,
    });
  } catch (err) {
    console.error("summarizePulseThread error:", err?.message || err);
    const status = err?.statusCode || 500;
    return res.status(status).json({
      success: false,
      message:
        status === 503
          ? "Nova AI is not configured on this server yet."
          : "Couldn't summarize this thread right now.",
    });
  }
};
