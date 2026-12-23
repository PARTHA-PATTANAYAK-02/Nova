import mongoose from "mongoose";
const postSchema = new mongoose.Schema({
  caption: { type: String, default: "" },
  image: { type: String, required: true },
  mediaType: { type: String, enum: ["image", "video"], default: "image" },
  mediaPublicId: { type: String },
  media: [
    {
      url: { type: String, required: true },
      mediaType: { type: String, enum: ["image", "video"], default: "image" },
      publicId: { type: String },
    },
  ],
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  comments: [{ type: mongoose.Schema.Types.ObjectId, ref: "Comment" }],
  reposts: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  repostOf: { type: mongoose.Schema.Types.ObjectId, ref: "Post", default: null },
  collaborators: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  taggedUsers: [
    {
      user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      x: { type: Number, default: 50 },
      y: { type: Number, default: 50 },
      mediaIndex: { type: Number, default: 0 },
    },
  ],
  poll: {
    question: { type: String, default: "" },
    options: [
      {
        text: { type: String, required: true },
        votes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      },
    ],
    expiresAt: { type: Date, default: null },
  },
  status: {
    type: String,
    enum: ["published", "scheduled"],
    default: "published",
  },
  scheduledFor: {
    type: Date,
    default: null,
  },
}, { timestamps: true });

postSchema.index({ createdAt: -1 });
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ status: 1, scheduledFor: 1 });

export const Post = mongoose.model("Post", postSchema);
