import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    os: {
      type: String,
      default: "Unknown OS",
      maxlength: 80,
    },
    browser: {
      type: String,
      default: "Web Browser",
      maxlength: 80,
    },
    deviceType: {
      type: String,
      enum: ["desktop", "mobile", "tablet"],
      default: "desktop",
    },
    userAgent: {
      type: String,
      default: "",
      maxlength: 350,
    },
    ip: {
      type: String,
      default: "",
      maxlength: 80,
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
  },
  { timestamps: true },
);

sessionSchema.index({ user: 1, lastActiveAt: -1 });

export const Session = mongoose.model("Session", sessionSchema);
