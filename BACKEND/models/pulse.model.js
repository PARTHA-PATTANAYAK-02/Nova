import mongoose from "mongoose";

export const PULSE_TYPES = ["thought", "discussion", "poll"];
export const PULSE_TOPICS = [
  "tech",
  "coding",
  "career",
  "ideas",
  "science",
  "lifestyle",
  "general",
];
export const PULSE_REPLY_PRIVACY = ["everyone", "following"];

const pulsePollOptionSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: 80 },
    votes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { _id: false }
);

const pulsePollSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 240 },
    options: { type: [pulsePollOptionSchema], default: [] },
    expiresAt: { type: Date, default: null },
  },
  { _id: false }
);

const pulseSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: PULSE_TYPES,
      default: "thought",
      index: true,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 140,
      default: "",
    },
    content: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    topic: {
      type: String,
      enum: PULSE_TOPICS,
      default: "general",
      index: true,
    },
    hashtags: {
      type: [String],
      default: [],
      index: true,
    },
    poll: {
      type: pulsePollSchema,
      default: null,
    },
    replyPrivacy: {
      type: String,
      enum: PULSE_REPLY_PRIVACY,
      default: "everyone",
    },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    reposts: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    bookmarks: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    replyCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    isQuote: {
      type: Boolean,
      default: false,
    },
    quotedPulse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Pulse",
      default: null,
      index: true,
    },
    askCard: {
      question: { type: String, trim: true, maxlength: 300, default: "" },
      isAnonymous: { type: Boolean, default: true },
      askerUsername: { type: String, trim: true, default: "" },
    },
    reports: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        reason: {
          type: String,
          enum: ["spam", "harassment", "hate", "misinformation", "other"],
          default: "other",
        },
        details: { type: String, trim: true, maxlength: 300, default: "" },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

pulseSchema.index({ createdAt: -1 });
pulseSchema.index({ topic: 1, createdAt: -1 });
pulseSchema.index({ author: 1, createdAt: -1 });

export const Pulse = mongoose.model("Pulse", pulseSchema);
