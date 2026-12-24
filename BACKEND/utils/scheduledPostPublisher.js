import { Post } from "../models/post.model.js";
import { User } from "../models/user.model.js";
import { io } from "../socket/socket.js";
import {
  createAndEmitNotification,
  notifyCreatorBellSubscribers,
} from "./notifications.js";

const POLL_INTERVAL_MS = 30 * 1000; // Check every 30 seconds
let timerId = null;
let running = false;

export const publishSingleScheduledPost = async (post) => {
  if (!post || post.status !== "scheduled") return null;

  const now = new Date();
  post.status = "published";
  post.scheduledFor = null;
  post.createdAt = now;
  await post.save();

  // Ensure post is listed on author's profile posts array
  await User.findByIdAndUpdate(post.author, {
    $addToSet: { posts: post._id },
  });

  await post.populate([
    { path: "author", select: "username fullName profilePicture" },
    { path: "collaborators", select: "username fullName profilePicture" },
    { path: "taggedUsers.user", select: "username fullName profilePicture" },
  ]);

  const authorIdStr = (post.author?._id || post.author)?.toString();
  const collabIds = (post.collaborators || []).map((c) =>
    (c?._id || c)?.toString()
  );

  // Send collab notifications
  for (const cId of collabIds) {
    if (cId && cId !== authorIdStr) {
      createAndEmitNotification({
        recipient: cId,
        actor: authorIdStr,
        type: "collab",
        postId: post._id,
      }).catch((err) => console.error("Scheduled collab notif error:", err));
    }
  }

  // Send tag notifications
  for (const t of post.taggedUsers || []) {
    const taggedId = (t.user?._id || t.user)?.toString();
    if (taggedId && taggedId !== authorIdStr && !collabIds.includes(taggedId)) {
      createAndEmitNotification({
        recipient: taggedId,
        actor: authorIdStr,
        type: "tag",
        postId: post._id,
      }).catch((err) => console.error("Scheduled tag notif error:", err));
    }
  }

  const excludeBellIds = [
    ...collabIds,
    ...(post.taggedUsers || []).map((t) => (t.user?._id || t.user)?.toString()),
  ];
  notifyCreatorBellSubscribers({
    authorId: authorIdStr,
    type: "new_post",
    postId: post._id,
    excludeIds: excludeBellIds,
  }).catch(() => {});

  io.emit("newPost", post);
  return post;
};

export const publishDueScheduledPosts = async () => {
  if (running) return;
  running = true;
  try {
    const duePosts = await Post.find({
      status: "scheduled",
      scheduledFor: { $lte: new Date() },
    })
      .sort({ scheduledFor: 1 })
      .limit(20);

    for (const post of duePosts) {
      try {
        await publishSingleScheduledPost(post);
      } catch (err) {
        console.error("Failed publishing scheduled post:", post._id, err);
      }
    }
  } catch (err) {
    console.error("Scheduled post publisher sweep error:", err);
  } finally {
    running = false;
  }
};

export const startScheduledPostPublisher = () => {
  if (timerId) return;
  // Immediate initial sweep on startup, then every 30s
  publishDueScheduledPosts();
  timerId = setInterval(publishDueScheduledPosts, POLL_INTERVAL_MS);
};
