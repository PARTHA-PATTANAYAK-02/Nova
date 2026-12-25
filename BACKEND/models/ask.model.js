import mongoose from "mongoose";

const askSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // Stored privately for anti-spam/moderation; NEVER returned when isAnonymous is true
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    question: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    answer: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    isAnonymous: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ["pending", "answered"],
      default: "pending",
      index: true,
    },
    pulseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Pulse",
      default: null,
    },
    answeredAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

askSchema.index({ recipient: 1, status: 1, createdAt: -1 });

export const Ask = mongoose.model("Ask", askSchema);
