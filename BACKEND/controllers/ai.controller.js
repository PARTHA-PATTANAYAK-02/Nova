import { User } from "../models/user.model.js";
import { chatWithNovaAIGemini } from "../services/novaAi.service.js";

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
