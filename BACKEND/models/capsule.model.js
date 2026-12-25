import mongoose from "mongoose";

export const CAPSULE_THEMES = ["cosmic", "sunset", "aurora", "gold", "minimal"];

const capsuleSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "",
    },
    // Strictly withheld by API responses until unlockAt <= now
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    theme: {
      type: String,
      enum: CAPSULE_THEMES,
      default: "cosmic",
    },
    unlockAt: {
      type: Date,
      required: true,
      index: true,
    },
    openedAt: {
      type: Date,
      default: null,
    },
    notified: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

capsuleSchema.index({ recipient: 1, unlockAt: 1 });
capsuleSchema.index({ sender: 1, createdAt: -1 });
capsuleSchema.index({ notified: 1, unlockAt: 1 });

export const Capsule = mongoose.model("Capsule", capsuleSchema);
