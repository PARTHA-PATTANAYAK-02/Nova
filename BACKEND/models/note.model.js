import mongoose from "mongoose";

const noteSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    emoji: {
      type: String,
      default: "",
      maxlength: 8,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// MongoDB TTL index automatically cleans up expired 24h notes
noteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Note = mongoose.model("Note", noteSchema);
