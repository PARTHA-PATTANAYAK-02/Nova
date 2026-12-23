import { Note } from "../models/note.model.js";
import { User } from "../models/user.model.js";
import { io } from "../socket/socket.js";

const NOTE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export const getNotes = async (req, res) => {
  try {
    const userId = req.id;
    const me = await User.findById(userId)
      .select("following followers")
      .lean();

    const allowedIds = new Set([String(userId)]);
    (me?.following || []).forEach((id) => allowedIds.add(String(id)));
    (me?.followers || []).forEach((id) => allowedIds.add(String(id)));

    const now = new Date();
    const notes = await Note.find({
      author: { $in: Array.from(allowedIds) },
      expiresAt: { $gt: now },
    })
      .populate({
        path: "author",
        select: "username fullName profilePicture",
      })
      .sort({ updatedAt: -1 })
      .lean();

    // Put current user's note first if present
    notes.sort((a, b) => {
      const aMine = String(a.author?._id || a.author) === String(userId) ? 1 : 0;
      const bMine = String(b.author?._id || b.author) === String(userId) ? 1 : 0;
      return bMine - aMine;
    });

    return res.status(200).json({
      success: true,
      notes,
    });
  } catch (error) {
    console.error("getNotes error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load notes right now.",
    });
  }
};

export const upsertNote = async (req, res) => {
  try {
    const userId = req.id;
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const emoji = typeof req.body?.emoji === "string" ? req.body.emoji.trim().slice(0, 8) : "";

    if (!text) {
      return res.status(400).json({
        success: false,
        message: "Note text cannot be empty.",
      });
    }

    if (text.length > 60) {
      return res.status(400).json({
        success: false,
        message: "Note must be 60 characters or fewer.",
      });
    }

    const expiresAt = new Date(Date.now() + NOTE_TTL_MS);

    const note = await Note.findOneAndUpdate(
      { author: userId },
      {
        $set: {
          text,
          emoji,
          expiresAt,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).populate({
      path: "author",
      select: "username fullName profilePicture",
    });

    io.emit("noteUpdated", note);

    return res.status(200).json({
      success: true,
      message: "Note shared for 24h!",
      note,
    });
  } catch (error) {
    console.error("upsertNote error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to share your note.",
    });
  }
};

export const deleteMyNote = async (req, res) => {
  try {
    const userId = req.id;
    await Note.deleteOne({ author: userId });

    io.emit("noteDeleted", { authorId: String(userId) });

    return res.status(200).json({
      success: true,
      message: "Note removed.",
    });
  } catch (error) {
    console.error("deleteMyNote error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to remove your note.",
    });
  }
};
