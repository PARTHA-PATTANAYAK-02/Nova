import mongoose from "mongoose";
import { Capsule, CAPSULE_THEMES } from "../models/capsule.model.js";
import { User } from "../models/user.model.js";
import { Notification } from "../models/notification.model.js";
import { createAndEmitNotification } from "../utils/notifications.js";

const USER_SELECT = "username fullName profilePicture";
const MAX_ACTIVE_SEALED_PER_USER = 25;
const MIN_DELAY_MS = 30 * 1000; // at least 30 seconds in the future
const MAX_DELAY_MS = 730 * 24 * 60 * 60 * 1000; // max ~2 years

function serializeCapsule(doc, viewerId) {
  const now = Date.now();
  const unlockTime = new Date(doc.unlockAt).getTime();
  const isUnlocked = unlockTime <= now;
  const senderId = (doc.sender?._id || doc.sender)?.toString();
  const recipientId = (doc.recipient?._id || doc.recipient)?.toString();
  const isSelf = senderId === recipientId;
  const isRecipient = recipientId === String(viewerId);

  return {
    _id: doc._id,
    sender: doc.sender,
    recipient: doc.recipient,
    isSelf,
    title: doc.title || "",
    theme: doc.theme || "cosmic",
    unlockAt: doc.unlockAt,
    createdAt: doc.createdAt,
    openedAt: doc.openedAt || null,
    isLocked: !isUnlocked,
    isReady: isUnlocked && !doc.openedAt && isRecipient,
    // Server-side lock: NEVER expose the message body before unlockAt!
    // Senders also cannot peek early at a capsule sealed for a friend (keeps it magical)
    // except once unlocked.
    message: isUnlocked && (isRecipient || doc.openedAt) ? doc.message : null,
  };
}

/* ══════════════ CREATE TIME CAPSULE ══════════════ */
export const createCapsule = async (req, res) => {
  try {
    const senderId = req.id;
    const rawRecipientId = req.body?.recipientId ? String(req.body.recipientId).trim() : String(senderId);
    const title = String(req.body?.title || "").trim().slice(0, 80);
    const message = String(req.body?.message || "").trim();
    const theme = CAPSULE_THEMES.includes(req.body?.theme) ? req.body.theme : "cosmic";
    const unlockAt = new Date(req.body?.unlockAt);

    if (!mongoose.Types.ObjectId.isValid(rawRecipientId)) {
      return res.status(400).json({ success: false, message: "Invalid recipient." });
    }
    if (!message) {
      return res.status(400).json({ success: false, message: "Write a message to seal inside the capsule." });
    }
    if (message.length > 2000) {
      return res.status(400).json({ success: false, message: "Message must be 2,000 characters or less." });
    }
    if (Number.isNaN(unlockAt.getTime())) {
      return res.status(400).json({ success: false, message: "Choose a valid unlock date and time." });
    }

    const delayMs = unlockAt.getTime() - Date.now();
    if (delayMs < MIN_DELAY_MS) {
      return res.status(400).json({
        success: false,
        message: "Unlock time must be at least 1 minute in the future.",
      });
    }
    if (delayMs > MAX_DELAY_MS) {
      return res.status(400).json({
        success: false,
        message: "Unlock date can be at most 2 years from now.",
      });
    }

    const activeCount = await Capsule.countDocuments({
      sender: senderId,
      unlockAt: { $gt: new Date() },
    });
    if (activeCount >= MAX_ACTIVE_SEALED_PER_USER) {
      return res.status(429).json({
        success: false,
        message: `You can have up to ${MAX_ACTIVE_SEALED_PER_USER} sealed capsules waiting at once.`,
      });
    }

    const isSelf = rawRecipientId === String(senderId);
    if (!isSelf) {
      const targetUser = await User.findById(rawRecipientId).select("_id").lean();
      if (!targetUser) {
        return res.status(404).json({ success: false, message: "Recipient not found." });
      }
    }

    const capsule = await Capsule.create({
      sender: senderId,
      recipient: rawRecipientId,
      title,
      message,
      theme,
      unlockAt,
      notified: false,
    });

    await capsule.populate([
      { path: "sender", select: USER_SELECT },
      { path: "recipient", select: USER_SELECT },
    ]);

    if (!isSelf) {
      createAndEmitNotification({
        recipient: rawRecipientId,
        actor: senderId,
        type: "capsule_received",
        capsuleId: capsule._id,
      }).catch(() => {});
    }

    return res.status(201).json({
      success: true,
      message: isSelf ? "Time Capsule sealed!" : "Time Capsule sent & sealed!",
      capsule: serializeCapsule(capsule, senderId),
    });
  } catch (error) {
    console.error("createCapsule error:", error);
    return res.status(500).json({ success: false, message: "Unable to seal Time Capsule." });
  }
};

/* ══════════════ LIST CAPSULES (RECEIVED / SENT / READY) ══════════════ */
export const getCapsules = async (req, res) => {
  try {
    const userId = req.id;
    const box = String(req.query.box || "received").toLowerCase();
    const now = new Date();

    let query = { recipient: userId };
    if (box === "sent") {
      query = { sender: userId, recipient: { $ne: userId } };
    } else if (box === "ready") {
      query = { recipient: userId, unlockAt: { $lte: now }, openedAt: null };
    } else if (box === "all") {
      query = { $or: [{ recipient: userId }, { sender: userId }] };
    }

    const [docs, readyCount] = await Promise.all([
      Capsule.find(query)
        .sort({ unlockAt: 1, createdAt: -1 })
        .limit(100)
        .populate("sender", USER_SELECT)
        .populate("recipient", USER_SELECT)
        .lean(),
      Capsule.countDocuments({
        recipient: userId,
        unlockAt: { $lte: now },
        openedAt: null,
      }),
    ]);

    return res.status(200).json({
      success: true,
      capsules: docs.map((d) => serializeCapsule(d, userId)),
      readyCount,
    });
  } catch (error) {
    console.error("getCapsules error:", error);
    return res.status(500).json({ success: false, message: "Unable to load Time Capsules." });
  }
};

/* ══════════════ BREAK SEAL & OPEN UNLOCKED CAPSULE ══════════════ */
export const openCapsule = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid Capsule ID." });
    }

    const capsule = await Capsule.findById(id)
      .populate("sender", USER_SELECT)
      .populate("recipient", USER_SELECT);

    if (!capsule) {
      return res.status(404).json({ success: false, message: "Time Capsule not found." });
    }

    const isRecipient = String(capsule.recipient?._id || capsule.recipient) === String(userId);
    if (!isRecipient) {
      return res.status(403).json({
        success: false,
        message: "Only the recipient can open this Time Capsule.",
      });
    }

    if (new Date(capsule.unlockAt).getTime() > Date.now()) {
      return res.status(403).json({
        success: false,
        message: "This Time Capsule is still sealed! Wait until the unlock time.",
      });
    }

    if (!capsule.openedAt) {
      capsule.openedAt = new Date();
      capsule.notified = true;
      await capsule.save();
    }

    return res.status(200).json({
      success: true,
      capsule: serializeCapsule(capsule, userId),
    });
  } catch (error) {
    console.error("openCapsule error:", error);
    return res.status(500).json({ success: false, message: "Unable to open Time Capsule." });
  }
};

/* ══════════════ DELETE CAPSULE ══════════════ */
export const deleteCapsule = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid Capsule ID." });
    }

    const capsule = await Capsule.findById(id);
    if (!capsule) {
      return res.status(404).json({ success: false, message: "Time Capsule not found." });
    }

    const isSender = String(capsule.sender) === String(userId);
    const isRecipient = String(capsule.recipient) === String(userId);
    if (!isSender && !isRecipient) {
      return res.status(403).json({ success: false, message: "Not authorized to delete this Capsule." });
    }

    await Promise.all([
      Capsule.deleteOne({ _id: capsule._id }),
      Notification.deleteMany({ capsuleId: capsule._id }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Time Capsule deleted.",
    });
  } catch (error) {
    console.error("deleteCapsule error:", error);
    return res.status(500).json({ success: false, message: "Unable to delete Time Capsule." });
  }
};
