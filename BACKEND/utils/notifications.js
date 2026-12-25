import { Notification } from "../models/notification.model.js";
import { getReceiverSocketIds, io } from "../socket/socket.js";
import { User } from "../models/user.model.js";
import { Post } from "../models/post.model.js";
import { sendNotificationPush } from "./webPush.js";

export const createAndEmitNotification = async ({
  recipient,
  actor,
  type,
  postId,
  pulseId,
  capsuleId,
  askId,
  anonymous = false,
  messageId,
  conversationId,
}) => {
  const notificationQuery = { recipient, actor, type };
  if (messageId) notificationQuery.messageId = messageId;
  if (postId) notificationQuery.postId = postId;
  if (pulseId) notificationQuery.pulseId = pulseId;
  if (capsuleId) notificationQuery.capsuleId = capsuleId;
  if (askId) notificationQuery.askId = askId;
  if (conversationId) notificationQuery.conversationId = conversationId;

  // Reuse the same DB document for repeat actions (e.g. liking the same post
  // again), but ALWAYS emit so every connected device updates in real time.
  let notification = await Notification.findOne(notificationQuery);
  const isNew = !notification;

  if (isNew) {
    // 500 CAPACITY CAP (FIFO): If at or above 500, purge oldest notifications
    const MAX_CENTER_CAPACITY = 500;
    const currentCount = await Notification.countDocuments({ recipient });
    if (currentCount >= MAX_CENTER_CAPACITY) {
      const excess = currentCount - MAX_CENTER_CAPACITY + 1;
      const oldestDocs = await Notification.find({ recipient })
        .sort({ createdAt: 1 })
        .limit(excess)
        .select("_id");
      if (oldestDocs.length > 0) {
        await Notification.deleteMany({
          _id: { $in: oldestDocs.map((d) => d._id) },
        });
      }
    }

    notification = await Notification.create({
      recipient,
      actor,
      type,
      postId,
      pulseId,
      capsuleId,
      askId,
      anonymous: Boolean(anonymous),
      messageId,
      conversationId,
      modalDismissed: false,
      read: false,
    });
  } else {
    // Un-dismiss and mark unread if repeated
    notification.modalDismissed = false;
    notification.read = false;
    await notification.save();
  }

  const actorDetails = await User.findById(actor).select(
    "username fullName profilePicture",
  );

  let postDetails = null;
  if (postId) {
    try {
      postDetails = await Post.findById(postId).select("image mediaType caption");
    } catch {}
  }

  // Strictly mask actor identity for anonymous Ask notifications!
  const safeActorDetails = anonymous
    ? { username: "anonymous", fullName: "Someone", profilePicture: "" }
    : actorDetails;

  const payload = {
    _id: notification._id,
    notificationId: notification._id,
    type,
    userId: anonymous ? null : actor,
    userDetails: safeActorDetails,
    postId,
    pulseId,
    capsuleId,
    askId,
    anonymous: Boolean(anonymous),
    post: postDetails,
    messageId,
    conversationId,
    read: false,
    createdAt: notification.createdAt,
    // Lets the client force the unread badge up even for a repeated event.
    repeat: !isNew,
  };
  for (const socketId of getReceiverSocketIds(recipient)) {
    io.to(socketId).emit("notification", payload);
  }

  // Trigger Web Push asynchronously so API responses & sockets stay instant.
  // Skip self-notifications except for unlocked self Time Capsules!
  if (
    recipient?.toString?.() !== actor?.toString?.() ||
    type === "capsule_unlocked"
  ) {
    sendNotificationPush({
      recipient,
      actorDetails: safeActorDetails,
      type,
      postId,
      pulseId,
      capsuleId,
      conversationId,
      notificationId: notification._id,
    }).catch((err) => {
      console.error("[WebPush] notification dispatch error:", err?.message || err);
    });
  }

  return notification;
};

// Notify users who explicitly enabled the Creator Bell on this author's profile
// (opt-in only — zero spam for regular followers).
export const notifyCreatorBellSubscribers = async ({
  authorId,
  type,
  postId,
  pulseId,
  excludeIds = [],
}) => {
  if (!authorId || !type) return;
  try {
    const excludeSet = new Set([
      String(authorId),
      ...excludeIds.filter(Boolean).map((id) => String(id)),
    ]);

    const subscribers = await User.find({
      notifyFromUsers: authorId,
    })
      .select("_id")
      .limit(200)
      .lean();

    for (const sub of subscribers) {
      const subId = String(sub._id);
      if (excludeSet.has(subId)) continue;
      createAndEmitNotification({
        recipient: sub._id,
        actor: authorId,
        type,
        postId,
        pulseId,
      }).catch((err) => {
        console.error("Creator bell notify error:", err?.message || err);
      });
    }
  } catch (err) {
    console.error("notifyCreatorBellSubscribers error:", err?.message || err);
  }
};
