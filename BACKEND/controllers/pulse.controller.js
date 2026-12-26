import mongoose from "mongoose";
import {
  Pulse,
  PULSE_REPLY_PRIVACY,
  PULSE_TOPICS,
  PULSE_TYPES,
} from "../models/pulse.model.js";
import { PulseReply } from "../models/pulseReply.model.js";
import { User } from "../models/user.model.js";
import { Notification } from "../models/notification.model.js";
import { getReceiverSocketIds, io } from "../socket/socket.js";
import {
  createAndEmitNotification,
  notifyCreatorBellSubscribers,
} from "../utils/notifications.js";

const AUTHOR_SELECT = "username fullName profilePicture";
const PULSE_POPULATE = [
  { path: "author", select: AUTHOR_SELECT },
  {
    path: "quotedPulse",
    select: "author type title content topic poll replyCount likes reposts createdAt",
    populate: { path: "author", select: AUTHOR_SELECT },
  },
];
const HASHTAG_RE = /#([\p{L}\p{M}\p{N}_]+)/gu;
const MENTION_RE = /@([a-zA-Z0-9_.-]+)/g;
const REPORT_REASONS = ["spam", "harassment", "hate", "misinformation", "other"];

let trendingTagsCache = { data: null, expiresAt: 0 };

function invalidateTrendingTagsCache() {
  trendingTagsCache = { data: null, expiresAt: 0 };
}

async function removeAndEmitPulseNotification({ recipient, actor, type, pulseId }) {
  try {
    await Notification.deleteMany({ recipient, actor, type, pulseId });
    const socketIds = getReceiverSocketIds(String(recipient));
    for (const sid of socketIds) {
      io.to(sid).emit("notificationRemoved", {
        actor: String(actor),
        pulseId: String(pulseId),
        type,
      });
    }
  } catch (err) {
    console.error("removeAndEmitPulseNotification error:", err?.message || err);
  }
}

function extractMentionUsernames(text = "") {
  const out = new Set();
  for (const match of String(text).matchAll(MENTION_RE)) {
    const uname = match[1]?.toLowerCase().trim();
    if (uname) out.add(uname);
  }
  return Array.from(out).slice(0, 10);
}

// Lightweight in-memory sliding-window spam guard (zero external infra)
const RATE_WINDOW_MS = 60 * 60 * 1000;
const MAX_PULSES_PER_HOUR = 20;
const MAX_REPLIES_PER_HOUR = 60;
const pulseRateMap = new Map();
const replyRateMap = new Map();

function checkRateLimit(map, userId, maxPerHour) {
  const key = String(userId);
  const now = Date.now();
  const timestamps = (map.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= maxPerHour) {
    map.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  map.set(key, timestamps);
  return true;
}

function extractHashtags(text = "") {
  const out = new Set();
  for (const match of String(text).matchAll(HASHTAG_RE)) {
    const tag = match[1]?.toLowerCase().trim();
    if (tag) out.add(tag);
  }
  return Array.from(out).slice(0, 12);
}

function isValidObjectId(id) {
  return typeof id === "string" && mongoose.Types.ObjectId.isValid(id);
}

function computePulseScore(pulse, mode = "for_you") {
  const likes = pulse.likes?.length || 0;
  const replies = pulse.replyCount || 0;
  const reposts = pulse.reposts?.length || 0;
  const pollVotes = Array.isArray(pulse.poll?.options)
    ? pulse.poll.options.reduce((sum, opt) => sum + (opt?.votes?.length || 0), 0)
    : 0;

  if (mode === "trending") {
    const hoursOld = Math.max(
      0,
      (Date.now() - new Date(pulse.createdAt || Date.now()).getTime()) / 3600000
    );
    const weight = likes * 2 + replies * 3 + reposts * 2.5 + pollVotes * 1.5;
    return (weight + 0.5) / Math.pow(hoursOld + 3, 0.6);
  }

  // for_you: balanced engagement + freshness decay
  const hoursOld = Math.max(
    0,
    (Date.now() - new Date(pulse.createdAt || Date.now()).getTime()) / 3600000
  );
  const engagement = likes + replies * 2 + reposts * 2 + pollVotes + 1;
  return engagement / Math.pow(hoursOld + 2, 0.85);
}

/* ══════════════ CREATE PULSE (TEXT-ONLY: THOUGHT / DISCUSSION / POLL) ══════════════ */
export const createPulse = async (req, res) => {
  try {
    const authorId = req.id;
    if (!checkRateLimit(pulseRateMap, authorId, MAX_PULSES_PER_HOUR)) {
      return res.status(429).json({
        success: false,
        message: "You're posting too fast. Please wait a bit before sharing another Pulse.",
      });
    }

    const type = PULSE_TYPES.includes(req.body.type) ? req.body.type : "thought";
    const topic = PULSE_TOPICS.includes(req.body.topic) ? req.body.topic : "general";
    const replyPrivacy = PULSE_REPLY_PRIVACY.includes(req.body.replyPrivacy)
      ? req.body.replyPrivacy
      : "everyone";
    const title = String(req.body.title || "").trim().slice(0, 140);
    const content = String(req.body.content || "").trim();

    let poll = null;

    if (type === "thought") {
      if (!content) {
        return res.status(400).json({ success: false, message: "Write a thought to post." });
      }
      if (content.length > 500) {
        return res.status(400).json({
          success: false,
          message: "Thoughts must be 500 characters or less.",
        });
      }
    } else if (type === "discussion") {
      if (!content) {
        return res.status(400).json({
          success: false,
          message: "Write your question or perspective to start a discussion.",
        });
      }
      if (content.length > 2000) {
        return res.status(400).json({
          success: false,
          message: "Discussions must be 2,000 characters or less.",
        });
      }
    } else if (type === "poll") {
      const rawPoll = req.body.poll || {};
      const question = String(rawPoll.question || content || "").trim().slice(0, 240);
      if (!question) {
        return res.status(400).json({
          success: false,
          message: "Enter a poll question.",
        });
      }
      const rawOptions = Array.isArray(rawPoll.options) ? rawPoll.options : [];
      const uniqueOptions = [
        ...new Set(
          rawOptions
            .map((opt) => String(typeof opt === "string" ? opt : opt?.text || "").trim().slice(0, 80))
            .filter(Boolean)
        ),
      ].slice(0, 4);

      if (uniqueOptions.length < 2) {
        return res.status(400).json({
          success: false,
          message: "Add at least 2 unique poll options.",
        });
      }

      const rawHours = Number(rawPoll.durationHours);
      const durationHours =
        Number.isFinite(rawHours) && rawHours > 0 ? Math.min(rawHours, 24 * 30) : null;

      poll = {
        question,
        options: uniqueOptions.map((text) => ({ text, votes: [] })),
        expiresAt: durationHours ? new Date(Date.now() + durationHours * 3600000) : null,
      };
    }

    const hashtags = extractHashtags(
      `${title} ${content} ${poll?.question || ""}`
    );

    // Optional Quote Pulse (flattened to 1 level so quotes never recursively nest)
    let quotedPulseId = null;
    let quotedPulseAuthorId = null;
    const rawQuotedId = req.body.quotedPulseId ? String(req.body.quotedPulseId).trim() : "";
    if (rawQuotedId) {
      if (!isValidObjectId(rawQuotedId)) {
        return res.status(400).json({ success: false, message: "Invalid quoted Pulse ID." });
      }
      const target = await Pulse.findById(rawQuotedId).select("_id author quotedPulse").lean();
      if (!target) {
        return res.status(404).json({ success: false, message: "Original Pulse not found." });
      }
      quotedPulseId = target.quotedPulse || target._id;
      quotedPulseAuthorId = target.author;
    }

    const pulse = await Pulse.create({
      author: authorId,
      type,
      title: type === "discussion" ? title : "",
      content: type === "poll" ? String(content || "").slice(0, 500) : content,
      topic,
      hashtags,
      poll,
      replyPrivacy,
      isQuote: Boolean(quotedPulseId),
      quotedPulse: quotedPulseId,
    });

    await pulse.populate(PULSE_POPULATE);
    invalidateTrendingTagsCache();

    // Count quote toward original Pulse's reposts & notify original author (skip self)
    if (quotedPulseId) {
      Pulse.updateOne(
        { _id: quotedPulseId },
        { $addToSet: { reposts: authorId } }
      ).catch(() => {});
      if (quotedPulseAuthorId && String(quotedPulseAuthorId) !== String(authorId)) {
        createAndEmitNotification({
          recipient: quotedPulseAuthorId,
          actor: authorId,
          type: "pulse_repost",
          pulseId: quotedPulseId,
        }).catch(() => {});
      }
    }

    // Real-time live feed broadcast for connected Pulse viewers
    io.emit("newPulse", pulse);

    // Emit Pulse mention notifications asynchronously (skip self)
    // and notify opt-in Creator Bell subscribers (excluding already-mentioned users)
    const mentionNames = extractMentionUsernames(
      `${title} ${content} ${poll?.question || ""}`
    );
    if (mentionNames.length > 0) {
      User.find({ username: { $in: mentionNames } })
        .select("_id username")
        .lean()
        .then((mentionedUsers) => {
          const mentionedIds = [];
          mentionedUsers.forEach((mu) => {
            if (String(mu._id) !== String(authorId)) {
              mentionedIds.push(String(mu._id));
              createAndEmitNotification({
                recipient: mu._id,
                actor: authorId,
                type: "pulse_mention",
                pulseId: pulse._id,
              }).catch(() => {});
            }
          });
          notifyCreatorBellSubscribers({
            authorId,
            type: "new_pulse",
            pulseId: pulse._id,
            excludeIds: mentionedIds,
          }).catch(() => {});
        })
        .catch(() => {
          notifyCreatorBellSubscribers({
            authorId,
            type: "new_pulse",
            pulseId: pulse._id,
          }).catch(() => {});
        });
    } else {
      notifyCreatorBellSubscribers({
        authorId,
        type: "new_pulse",
        pulseId: pulse._id,
      }).catch(() => {});
    }

    return res.status(201).json({
      success: true,
      message: "Pulse published!",
      pulse,
    });
  } catch (error) {
    console.error("createPulse error:", error);
    return res.status(500).json({ success: false, message: "Unable to create Pulse." });
  }
};

/* ══════════════ GET PULSE FEED (FOR YOU / FOLLOWING / TRENDING) ══════════════ */
export const getPulseFeed = async (req, res) => {
  try {
    const userId = req.id;
    const tab = String(req.query.tab || "for_you").toLowerCase();
    const topic = String(req.query.topic || "all").toLowerCase();
    const type = String(req.query.type || "all").toLowerCase();
    const q = String(req.query.q || "").trim();
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 15, 1), 30);

    const filter = {};

    // Hide muted and blocked authors from this user's Pulse feed
    const me = await User.findById(userId)
      .select("following blockedUsers pulseMutedUsers")
      .lean();
    const excludedIds = [
      ...(me?.blockedUsers || []),
      ...(me?.pulseMutedUsers || []),
    ].map((id) => String(id));

    if (topic !== "all" && PULSE_TOPICS.includes(topic)) {
      filter.topic = topic;
    }

    if (type !== "all" && PULSE_TYPES.includes(type)) {
      filter.type = type;
    }

    if (q) {
      if (q.startsWith("#")) {
        const cleanTag = q.slice(1).toLowerCase().trim();
        if (cleanTag) filter.hashtags = cleanTag;
      } else {
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
          { content: { $regex: escaped, $options: "i" } },
          { title: { $regex: escaped, $options: "i" } },
          { "poll.question": { $regex: escaped, $options: "i" } },
          { hashtags: q.toLowerCase() },
        ];
      }
    }

    if (tab === "following") {
      const excludedSet = new Set(excludedIds);
      const allowedAuthors = [userId, ...(me?.following || [])].filter(
        (id) => !excludedSet.has(String(id))
      );
      filter.author = { $in: allowedAuthors };

      const raw = await Pulse.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit + 1)
        .populate(PULSE_POPULATE)
        .lean();

      const hasMore = raw.length > limit;
      return res.status(200).json({
        success: true,
        pulses: hasMore ? raw.slice(0, limit) : raw,
        page,
        hasMore,
      });
    }

    if (excludedIds.length > 0) {
      filter.author = { $nin: excludedIds };
    }

    // For You & Trending: fetch a generous recent window, rank in JS (zero Mongo aggregation cost)
    const pool = await Pulse.find(filter)
      .sort({ createdAt: -1 })
      .limit(120)
      .populate(PULSE_POPULATE)
      .lean();

    const mode = tab === "trending" ? "trending" : "for_you";
    pool.sort((a, b) => computePulseScore(b, mode) - computePulseScore(a, mode));

    const start = (page - 1) * limit;
    const sliced = pool.slice(start, start + limit);
    const hasMore = start + limit < pool.length;

    return res.status(200).json({
      success: true,
      pulses: sliced,
      page,
      hasMore,
    });
  } catch (error) {
    console.error("getPulseFeed error:", error);
    return res.status(500).json({ success: false, message: "Unable to load Pulse feed." });
  }
};

/* ══════════════ GET SINGLE PULSE + THREADED REPLIES (1 NESTED LEVEL) ══════════════ */
export const getPulseById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }

    const pulse = await Pulse.findById(id).populate(PULSE_POPULATE).lean();
    if (!pulse) {
      return res.status(404).json({ success: false, message: "Pulse not found." });
    }

    const rawReplies = await PulseReply.find({ pulse: id })
      .sort({ createdAt: 1 })
      .populate("author", AUTHOR_SELECT)
      .lean();

    // Group into top-level + max 1 nested level
    const byParent = new Map();
    const topLevel = [];
    for (const r of rawReplies) {
      if (!r.parentReply) {
        topLevel.push({ ...r, children: [] });
      } else {
        const key = String(r.parentReply);
        if (!byParent.has(key)) byParent.set(key, []);
        byParent.get(key).push(r);
      }
    }
    for (const parent of topLevel) {
      parent.children = byParent.get(String(parent._id)) || [];
    }

    return res.status(200).json({
      success: true,
      pulse,
      replies: topLevel,
    });
  } catch (error) {
    console.error("getPulseById error:", error);
    return res.status(500).json({ success: false, message: "Unable to load Pulse." });
  }
};

/* ══════════════ EDIT PULSE (OWNER ONLY) ══════════════ */
export const editPulse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }

    const pulse = await Pulse.findById(id);
    if (!pulse) {
      return res.status(404).json({ success: false, message: "Pulse not found." });
    }
    if (String(pulse.author) !== String(req.id)) {
      return res.status(403).json({ success: false, message: "You can only edit your own Pulse." });
    }

    if (typeof req.body.content === "string") {
      const nextContent = req.body.content.trim();
      const maxLen = pulse.type === "discussion" ? 2000 : 500;
      if (pulse.type !== "poll" && !nextContent) {
        return res.status(400).json({ success: false, message: "Content cannot be empty." });
      }
      if (nextContent.length > maxLen) {
        return res.status(400).json({
          success: false,
          message: `Maximum ${maxLen} characters allowed.`,
        });
      }
      pulse.content = nextContent;
    }

    if (pulse.type === "discussion" && typeof req.body.title === "string") {
      pulse.title = req.body.title.trim().slice(0, 140);
    }

    if (PULSE_TOPICS.includes(req.body.topic)) {
      pulse.topic = req.body.topic;
    }

    if (PULSE_REPLY_PRIVACY.includes(req.body.replyPrivacy)) {
      pulse.replyPrivacy = req.body.replyPrivacy;
    }

    pulse.hashtags = extractHashtags(
      `${pulse.title || ""} ${pulse.content || ""} ${pulse.poll?.question || ""}`
    );
    pulse.editedAt = new Date();
    await pulse.save();
    await pulse.populate(PULSE_POPULATE);

    return res.status(200).json({
      success: true,
      message: "Pulse updated.",
      pulse,
    });
  } catch (error) {
    console.error("editPulse error:", error);
    return res.status(500).json({ success: false, message: "Unable to update Pulse." });
  }
};

/* ══════════════ DELETE PULSE (OWNER ONLY) ══════════════ */
export const deletePulse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }

    const pulse = await Pulse.findById(id);
    if (!pulse) {
      return res.status(404).json({ success: false, message: "Pulse not found." });
    }
    if (String(pulse.author) !== String(req.id)) {
      return res.status(403).json({ success: false, message: "You can only delete your own Pulse." });
    }

    await Promise.all([
      PulseReply.deleteMany({ pulse: pulse._id }),
      Notification.deleteMany({ pulseId: pulse._id }),
      User.updateOne(
        { _id: pulse.author, pinnedPulse: pulse._id },
        { $set: { pinnedPulse: null } }
      ),
      Pulse.deleteOne({ _id: pulse._id }),
    ]);
    invalidateTrendingTagsCache();
    io.emit("pulseDeleted", { pulseId: String(pulse._id) });

    return res.status(200).json({
      success: true,
      message: "Pulse deleted.",
    });
  } catch (error) {
    console.error("deletePulse error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete Pulse." });
  }
};

/* ══════════════ LIKE / REPOST / BOOKMARK TOGGLES ══════════════ */
export const toggleLikePulse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }
    const pulse = await Pulse.findById(id);
    if (!pulse) return res.status(404).json({ success: false, message: "Pulse not found." });

    const uid = String(req.id);
    const hasLiked = pulse.likes.some((v) => String(v) === uid);
    if (hasLiked) {
      pulse.likes = pulse.likes.filter((v) => String(v) !== uid);
    } else {
      pulse.likes.push(req.id);
    }
    await pulse.save();

    if (!hasLiked && String(pulse.author) !== uid) {
      createAndEmitNotification({
        recipient: pulse.author,
        actor: req.id,
        type: "pulse_like",
        pulseId: pulse._id,
      }).catch(() => {});
    } else if (hasLiked && String(pulse.author) !== uid) {
      removeAndEmitPulseNotification({
        recipient: pulse.author,
        actor: req.id,
        type: "pulse_like",
        pulseId: pulse._id,
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      liked: !hasLiked,
      likes: pulse.likes,
    });
  } catch (error) {
    console.error("toggleLikePulse error:", error);
    return res.status(500).json({ success: false, message: "Unable to update like." });
  }
};

export const toggleRepostPulse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }
    const pulse = await Pulse.findById(id);
    if (!pulse) return res.status(404).json({ success: false, message: "Pulse not found." });

    const uid = String(req.id);
    const hasReposted = pulse.reposts.some((v) => String(v) === uid);
    if (hasReposted) {
      pulse.reposts = pulse.reposts.filter((v) => String(v) !== uid);
    } else {
      pulse.reposts.push(req.id);
    }
    await pulse.save();

    if (!hasReposted && String(pulse.author) !== uid) {
      createAndEmitNotification({
        recipient: pulse.author,
        actor: req.id,
        type: "pulse_repost",
        pulseId: pulse._id,
      }).catch(() => {});
    } else if (hasReposted && String(pulse.author) !== uid) {
      removeAndEmitPulseNotification({
        recipient: pulse.author,
        actor: req.id,
        type: "pulse_repost",
        pulseId: pulse._id,
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      reposted: !hasReposted,
      reposts: pulse.reposts,
    });
  } catch (error) {
    console.error("toggleRepostPulse error:", error);
    return res.status(500).json({ success: false, message: "Unable to update repost." });
  }
};

export const toggleBookmarkPulse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }
    const pulse = await Pulse.findById(id);
    if (!pulse) return res.status(404).json({ success: false, message: "Pulse not found." });

    const uid = String(req.id);
    const hasSaved = pulse.bookmarks.some((v) => String(v) === uid);
    if (hasSaved) {
      pulse.bookmarks = pulse.bookmarks.filter((v) => String(v) !== uid);
    } else {
      pulse.bookmarks.push(req.id);
    }
    await pulse.save();

    return res.status(200).json({
      success: true,
      bookmarked: !hasSaved,
      bookmarks: pulse.bookmarks,
      message: hasSaved ? "Removed from saved" : "Pulse saved!",
    });
  } catch (error) {
    console.error("toggleBookmarkPulse error:", error);
    return res.status(500).json({ success: false, message: "Unable to update bookmark." });
  }
};

/* ══════════════ POLL VOTE ══════════════ */
export const voteOnPulsePoll = async (req, res) => {
  try {
    const { id } = req.params;
    const optionIndex = Number(req.body.optionIndex);
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }
    const pulse = await Pulse.findById(id);
    if (!pulse || pulse.type !== "poll" || !pulse.poll) {
      return res.status(404).json({ success: false, message: "Poll not found." });
    }
    if (pulse.poll.expiresAt && new Date(pulse.poll.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: "This poll has ended." });
    }
    if (
      !Number.isInteger(optionIndex) ||
      optionIndex < 0 ||
      optionIndex >= pulse.poll.options.length
    ) {
      return res.status(400).json({ success: false, message: "Invalid option." });
    }

    const uid = String(req.id);
    let alreadyOnSame = false;
    pulse.poll.options.forEach((opt, idx) => {
      const had = opt.votes.some((v) => String(v) === uid);
      if (had && idx === optionIndex) alreadyOnSame = true;
      opt.votes = opt.votes.filter((v) => String(v) !== uid);
    });
    if (!alreadyOnSame) {
      pulse.poll.options[optionIndex].votes.push(req.id);
    }

    pulse.markModified("poll");
    await pulse.save();

    return res.status(200).json({
      success: true,
      poll: pulse.poll,
    });
  } catch (error) {
    console.error("voteOnPulsePoll error:", error);
    return res.status(500).json({ success: false, message: "Unable to record vote." });
  }
};

/* ══════════════ REPLIES (MAX 1 NESTED LEVEL) ══════════════ */
export const createPulseReply = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }
    if (!checkRateLimit(replyRateMap, userId, MAX_REPLIES_PER_HOUR)) {
      return res.status(429).json({
        success: false,
        message: "You're replying too fast. Please wait a moment.",
      });
    }

    const content = String(req.body.content || "").trim();
    if (!content) {
      return res.status(400).json({ success: false, message: "Reply cannot be empty." });
    }
    if (content.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Reply must be 1,000 characters or less.",
      });
    }

    const pulse = await Pulse.findById(id);
    if (!pulse) {
      return res.status(404).json({ success: false, message: "Pulse not found." });
    }

    // Enforce replyPrivacy
    if (pulse.replyPrivacy === "following" && String(pulse.author) !== String(userId)) {
      const author = await User.findById(pulse.author).select("following").lean();
      const allowed = (author?.following || []).some((fid) => String(fid) === String(userId));
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: "Only people the author follows can reply to this Pulse.",
        });
      }
    }

    // Enforce max 1 nested reply level
    let parentReplyId = null;
    if (req.body.parentReplyId && isValidObjectId(req.body.parentReplyId)) {
      const parent = await PulseReply.findById(req.body.parentReplyId).lean();
      if (parent && String(parent.pulse) === String(pulse._id)) {
        parentReplyId = parent.parentReply ? parent.parentReply : parent._id;
      }
    }

    const reply = await PulseReply.create({
      pulse: pulse._id,
      author: userId,
      parentReply: parentReplyId,
      content,
    });
    await reply.populate("author", AUTHOR_SELECT);

    pulse.replyCount = (pulse.replyCount || 0) + 1;
    await pulse.save();

    // Notify Pulse author, parent reply author, and any @mentioned users (deduped)
    const notified = new Set([String(userId)]);
    if (!notified.has(String(pulse.author))) {
      notified.add(String(pulse.author));
      createAndEmitNotification({
        recipient: pulse.author,
        actor: userId,
        type: "pulse_reply",
        pulseId: pulse._id,
      }).catch(() => {});
    }
    const notifyMentionsInReply = () => {
      const mentionNames = extractMentionUsernames(content);
      if (mentionNames.length === 0) return;
      User.find({ username: { $in: mentionNames } })
        .select("_id username")
        .lean()
        .then((mentionedUsers) => {
          mentionedUsers.forEach((mu) => {
            const muId = String(mu._id);
            if (!notified.has(muId)) {
              notified.add(muId);
              createAndEmitNotification({
                recipient: mu._id,
                actor: userId,
                type: "pulse_mention",
                pulseId: pulse._id,
              }).catch(() => {});
            }
          });
        })
        .catch(() => {});
    };
    if (parentReplyId) {
      PulseReply.findById(parentReplyId)
        .select("author")
        .lean()
        .then((parentDoc) => {
          if (parentDoc?.author && !notified.has(String(parentDoc.author))) {
            notified.add(String(parentDoc.author));
            createAndEmitNotification({
              recipient: parentDoc.author,
              actor: userId,
              type: "pulse_reply",
              pulseId: pulse._id,
            }).catch(() => {});
          }
          notifyMentionsInReply();
        })
        .catch(() => notifyMentionsInReply());
    } else {
      notifyMentionsInReply();
    }

    return res.status(201).json({
      success: true,
      reply: { ...reply.toObject(), children: [] },
      replyCount: pulse.replyCount,
    });
  } catch (error) {
    console.error("createPulseReply error:", error);
    return res.status(500).json({ success: false, message: "Unable to post reply." });
  }
};

export const toggleLikePulseReply = async (req, res) => {
  try {
    const { replyId } = req.params;
    if (!isValidObjectId(replyId)) {
      return res.status(400).json({ success: false, message: "Invalid reply ID." });
    }

    const reply = await PulseReply.findById(replyId);
    if (!reply) return res.status(404).json({ success: false, message: "Reply not found." });

    const uid = String(req.id);
    const hasLiked = reply.likes.some((v) => String(v) === uid);
    if (hasLiked) {
      reply.likes = reply.likes.filter((v) => String(v) !== uid);
    } else {
      reply.likes.push(req.id);
    }
    await reply.save();

    if (String(reply.author) !== uid) {
      if (!hasLiked) {
        createAndEmitNotification({
          recipient: reply.author,
          actor: req.id,
          type: "pulse_like",
          pulseId: reply.pulse,
        }).catch(() => {});
      } else {
        removeAndEmitPulseNotification({
          recipient: reply.author,
          actor: req.id,
          type: "pulse_like",
          pulseId: reply.pulse,
        }).catch(() => {});
      }
    }

    return res.status(200).json({
      success: true,
      liked: !hasLiked,
      likes: reply.likes,
    });
  } catch (error) {
    console.error("toggleLikePulseReply error:", error);
    return res.status(500).json({ success: false, message: "Unable to update reply like." });
  }
};

/* ══════════════ SAVED (BOOKMARKED) PULSES FOR LOGGED-IN USER ══════════════ */
export const getSavedPulses = async (req, res) => {
  try {
    const pulses = await Pulse.find({ bookmarks: req.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate(PULSE_POPULATE)
      .lean();

    return res.status(200).json({
      success: true,
      pulses,
    });
  } catch (error) {
    console.error("getSavedPulses error:", error);
    return res.status(500).json({ success: false, message: "Unable to load saved Pulses." });
  }
};

/* ══════════════ USER PULSES (FOR PROFILE PULSE TAB: PULSES / REPLIES / LIKES + STATS) ══════════════ */
export const getUserPulses = async (req, res) => {
  try {
    const rawId = String(req.params.id || "").trim().replace(/^@/, "");
    const tab = String(req.query.tab || "pulses").toLowerCase();
    if (!rawId) {
      return res.status(400).json({ success: false, message: "User identifier required." });
    }

    let targetUserId = null;
    if (mongoose.Types.ObjectId.isValid(rawId)) {
      targetUserId = rawId;
    } else {
      const escaped = rawId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const found = await User.findOne({ username: new RegExp(`^${escaped}$`, "i") })
        .select("_id")
        .lean();
      if (!found) {
        return res.status(404).json({ success: false, message: "User not found." });
      }
      targetUserId = found._id;
    }

    const isSelf = String(targetUserId) === String(req.id);

    // Lightweight aggregate engagement stats from user's own Pulses + pinned Pulse
    const [targetUserDoc, authoredPulsesRaw] = await Promise.all([
      User.findById(targetUserId).select("pinnedPulse").lean(),
      Pulse.find({ author: targetUserId })
        .sort({ createdAt: -1 })
        .limit(100)
        .populate(PULSE_POPULATE)
        .lean(),
    ]);
    const pinnedId = targetUserDoc?.pinnedPulse ? String(targetUserDoc.pinnedPulse) : "";
    const authoredPulses = authoredPulsesRaw
      .map((p) => ({ ...p, isPinned: Boolean(pinnedId && String(p._id) === pinnedId) }))
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));

    const stats = authoredPulses.reduce(
      (acc, p) => {
        acc.totalPulses += 1;
        acc.totalLikes += p.likes?.length || 0;
        acc.totalReplies += p.replyCount || 0;
        acc.totalReposts += p.reposts?.length || 0;
        if (p.type === "poll" && Array.isArray(p.poll?.options)) {
          acc.totalVotes += p.poll.options.reduce(
            (s, opt) => s + (opt.votes?.length || 0),
            0
          );
        }
        return acc;
      },
      { totalPulses: 0, totalLikes: 0, totalReplies: 0, totalReposts: 0, totalVotes: 0 }
    );

    if (tab === "replies") {
      const replies = await PulseReply.find({ author: targetUserId })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate("author", AUTHOR_SELECT)
        .populate({
          path: "pulse",
          select: "title content type topic author poll.question createdAt",
          populate: { path: "author", select: AUTHOR_SELECT },
        })
        .lean();

      return res.status(200).json({
        success: true,
        replies: replies.filter((r) => Boolean(r.pulse)),
        stats,
      });
    }

    if (tab === "likes") {
      if (!isSelf) {
        return res.status(403).json({
          success: false,
          private: true,
          message: "Liked Pulses are private.",
        });
      }

      const likedPulses = await Pulse.find({ likes: targetUserId })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate(PULSE_POPULATE)
        .lean();

      return res.status(200).json({
        success: true,
        pulses: likedPulses,
        stats,
      });
    }

    return res.status(200).json({
      success: true,
      pulses: authoredPulses.slice(0, 50),
      stats,
    });
  } catch (error) {
    console.error("getUserPulses error:", error);
    return res.status(500).json({ success: false, message: "Unable to load user Pulses." });
  }
};

export const deletePulseReply = async (req, res) => {
  try {
    const { replyId } = req.params;
    if (!isValidObjectId(replyId)) {
      return res.status(400).json({ success: false, message: "Invalid reply ID." });
    }

    const reply = await PulseReply.findById(replyId);
    if (!reply) return res.status(404).json({ success: false, message: "Reply not found." });

    const pulse = await Pulse.findById(reply.pulse);
    const isReplyOwner = String(reply.author) === String(req.id);
    const isPulseOwner = pulse && String(pulse.author) === String(req.id);
    if (!isReplyOwner && !isPulseOwner) {
      return res.status(403).json({ success: false, message: "Not authorized to delete this reply." });
    }

    const childRes = await PulseReply.deleteMany({ parentReply: reply._id });
    await PulseReply.deleteOne({ _id: reply._id });
    const removedCount = 1 + (childRes?.deletedCount || 0);

    if (pulse) {
      pulse.replyCount = Math.max(0, (pulse.replyCount || 0) - removedCount);
      await pulse.save();
    }

    return res.status(200).json({
      success: true,
      removedCount,
      replyCount: pulse?.replyCount ?? 0,
    });
  } catch (error) {
    console.error("deletePulseReply error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete reply." });
  }
};

/* ══════════════ TRENDING PULSE HASHTAGS (14-DAY WINDOW, 2-MIN CACHE) ══════════════ */
export const getTrendingPulseTags = async (req, res) => {
  try {
    if (trendingTagsCache.data && Date.now() < trendingTagsCache.expiresAt) {
      return res.status(200).json({ success: true, tags: trendingTagsCache.data });
    }

    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const recentPulses = await Pulse.find({
      createdAt: { $gte: since },
      hashtags: { $exists: true, $ne: [] },
    })
      .select("hashtags")
      .limit(300)
      .lean();

    const counts = new Map();
    for (const p of recentPulses) {
      const unique = new Set(
        (p.hashtags || []).map((t) => String(t).toLowerCase().trim()).filter(Boolean)
      );
      unique.forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1));
    }

    const tags = Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, 8);

    trendingTagsCache = { data: tags, expiresAt: Date.now() + 2 * 60 * 1000 };
    return res.status(200).json({ success: true, tags });
  } catch (error) {
    console.error("getTrendingPulseTags error:", error);
    return res.status(500).json({ success: false, message: "Unable to load trending tags." });
  }
};

/* ══════════════ REPORT PULSE ══════════════ */
export const reportPulse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }

    const reason = REPORT_REASONS.includes(req.body.reason) ? req.body.reason : "other";
    const details = String(req.body.details || "").trim().slice(0, 300);

    const pulse = await Pulse.findById(id);
    if (!pulse) {
      return res.status(404).json({ success: false, message: "Pulse not found." });
    }
    if (String(pulse.author) === String(req.id)) {
      return res.status(400).json({ success: false, message: "You cannot report your own Pulse." });
    }

    const alreadyReported = (pulse.reports || []).some(
      (r) => String(r.user) === String(req.id)
    );
    if (alreadyReported) {
      return res.status(200).json({
        success: true,
        alreadyReported: true,
        message: "You've already reported this Pulse. Thanks for letting us know.",
      });
    }

    pulse.reports.push({ user: req.id, reason, details });
    await pulse.save();

    return res.status(201).json({
      success: true,
      message: "Report submitted. Our team will review this Pulse.",
    });
  } catch (error) {
    console.error("reportPulse error:", error);
    return res.status(500).json({ success: false, message: "Unable to submit report." });
  }
};

/* ══════════════ PIN / UNPIN OWN PULSE ON PROFILE ══════════════ */
export const togglePinPulse = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid Pulse ID." });
    }
    const pulse = await Pulse.findById(id).select("_id author").lean();
    if (!pulse) {
      return res.status(404).json({ success: false, message: "Pulse not found." });
    }
    if (String(pulse.author) !== String(req.id)) {
      return res.status(403).json({ success: false, message: "You can only pin your own Pulse." });
    }

    const me = await User.findById(req.id).select("pinnedPulse");
    const isAlreadyPinned = me?.pinnedPulse && String(me.pinnedPulse) === String(pulse._id);
    me.pinnedPulse = isAlreadyPinned ? null : pulse._id;
    await me.save();

    return res.status(200).json({
      success: true,
      pinned: !isAlreadyPinned,
      pinnedPulseId: me.pinnedPulse,
      message: isAlreadyPinned ? "Pulse unpinned from profile." : "Pinned to top of your Pulse tab!",
    });
  } catch (error) {
    console.error("togglePinPulse error:", error);
    return res.status(500).json({ success: false, message: "Unable to update pin." });
  }
};

/* ══════════════ MUTE / UNMUTE AUTHOR IN PULSE ══════════════ */
export const toggleMutePulseAuthor = async (req, res) => {
  try {
    const targetId = String(req.params.userId || "").trim();
    if (!isValidObjectId(targetId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }
    if (targetId === String(req.id)) {
      return res.status(400).json({ success: false, message: "You cannot mute yourself." });
    }

    const me = await User.findById(req.id).select("pulseMutedUsers");
    if (!me) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const list = me.pulseMutedUsers || [];
    const isMuted = list.some((id) => String(id) === targetId);
    me.pulseMutedUsers = isMuted
      ? list.filter((id) => String(id) !== targetId)
      : [...list, targetId];
    await me.save();

    return res.status(200).json({
      success: true,
      muted: !isMuted,
      message: isMuted
        ? "Author unmuted in Pulse."
        : "Author muted from your Pulse feed.",
    });
  } catch (error) {
    console.error("toggleMutePulseAuthor error:", error);
    return res.status(500).json({ success: false, message: "Unable to update mute setting." });
  }
};
