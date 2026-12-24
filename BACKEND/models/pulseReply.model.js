import mongoose from "mongoose";

const pulseReplySchema = new mongoose.Schema(
  {
    pulse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Pulse",
      required: true,
      index: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    // Max 1 nested reply level (enforced in controller)
    parentReply: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PulseReply",
      default: null,
      index: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

pulseReplySchema.index({ pulse: 1, createdAt: 1 });

export const PulseReply = mongoose.model("PulseReply", pulseReplySchema);
