import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: [
        "like",
        "comment",
        "message",
        "follow",
        "repost",
        "tag",
        "collab",
        "pulse_like",
        "pulse_reply",
        "pulse_repost",
        "pulse_mention",
        "new_post",
        "new_pulse",
        "capsule_received",
        "capsule_unlocked",
        "ask_received",
        "ask_answered",
      ],
      required: true,
    },
    postId: { type: mongoose.Schema.Types.ObjectId, ref: "Post" },
    pulseId: { type: mongoose.Schema.Types.ObjectId, ref: "Pulse" },
    capsuleId: { type: mongoose.Schema.Types.ObjectId, ref: "Capsule" },
    askId: { type: mongoose.Schema.Types.ObjectId, ref: "Ask" },
    anonymous: { type: Boolean, default: false },
    messageId: { type: mongoose.Schema.Types.ObjectId, ref: "Message" },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
    },
    read: { type: Boolean, default: false },
    modalDismissed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, modalDismissed: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, read: 1 });

export const Notification = mongoose.model("Notification", notificationSchema);
