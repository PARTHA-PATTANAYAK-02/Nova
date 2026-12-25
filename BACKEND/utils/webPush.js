import { sendNotification, setVapidDetails } from "web-push";
import { environment } from "../config/environment.js";
import { PushSubscription } from "../models/pushSubscription.model.js";

let configured = false;
let warnedMissingKeys = false;

const ensureConfigured = () => {
  if (configured) return true;

  const { vapidPublicKey, vapidPrivateKey, vapidSubject } = environment.push;
  if (!vapidPublicKey || !vapidPrivateKey) {
    if (!warnedMissingKeys) {
      warnedMissingKeys = true;
      console.warn(
        "[WebPush] VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY is missing. Background push notifications are disabled.",
      );
    }
    return false;
  }

  setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  configured = true;
  return true;
};

export const isPushConfigured = () => ensureConfigured();

export const getPublicVapidKey = () =>
  ensureConfigured() ? environment.push.vapidPublicKey : null;

export const sendPushToUser = async (userId, payload) => {
  if (!userId || !ensureConfigured()) return { sent: 0, failed: 0, removed: 0 };

  const subscriptions = await PushSubscription.find({ user: userId }).lean();
  if (!subscriptions.length) return { sent: 0, failed: 0, removed: 0 };

  const body = JSON.stringify(payload);
  let sent = 0;
  let failed = 0;
  const expiredIds = [];

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth,
            },
          },
          body,
          { TTL: 60 * 60 * 24 },
        );
        sent += 1;
      } catch (error) {
        failed += 1;
        const statusCode = error?.statusCode;
        // 404 Not Found or 410 Gone means the subscription is expired/revoked
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub._id);
        } else {
          console.error(
            `[WebPush] Failed to deliver push (${statusCode || "unknown"}):`,
            error?.body || error?.message,
          );
        }
      }
    }),
  );

  if (expiredIds.length > 0) {
    await PushSubscription.deleteMany({ _id: { $in: expiredIds } }).catch(() => {});
  }

  return { sent, failed, removed: expiredIds.length };
};

const getNotificationCopy = ({ type, actorName, postId, pulseId, actorId, conversationId }) => {
  switch (type) {
    case "message":
      return {
        title: actorName,
        body: "Sent you a new message",
        url: conversationId ? `/chat` : "/chat",
        tag: `nova-msg-${actorId || "chat"}`,
      };
    case "comment":
      return {
        title: "New Comment on Nova",
        body: `${actorName} commented on your post`,
        url: postId ? `/post/${postId}` : "/notifications",
        tag: `nova-comment-${postId || "post"}`,
      };
    case "like":
      return {
        title: "New Like on Nova",
        body: `${actorName} liked your post`,
        url: postId ? `/post/${postId}` : "/notifications",
        tag: `nova-like-${postId || "post"}`,
      };
    case "follow":
      return {
        title: "New Follower on Nova",
        body: `${actorName} started following you`,
        url: actorId ? `/profile/${actorId}` : "/notifications",
        tag: `nova-follow-${actorId || "user"}`,
      };
    case "repost":
      return {
        title: "Post Reposted",
        body: `${actorName} reposted your post`,
        url: postId ? `/post/${postId}` : "/notifications",
        tag: `nova-repost-${postId || "post"}`,
      };
    case "tag":
      return {
        title: "You Were Tagged",
        body: `${actorName} tagged you in a post`,
        url: postId ? `/post/${postId}` : "/notifications",
        tag: `nova-tag-${postId || "post"}`,
      };
    case "collab":
      return {
        title: "Collaboration Invite",
        body: `${actorName} invited you to collaborate on a post`,
        url: postId ? `/post/${postId}` : "/notifications",
        tag: `nova-collab-${postId || "post"}`,
      };
    case "pulse_like":
      return {
        title: "New Pulse Like",
        body: `${actorName} liked your Pulse`,
        url: pulseId ? `/pulse/${pulseId}` : "/pulse",
        tag: `nova-pulse-like-${pulseId || "pulse"}`,
      };
    case "pulse_reply":
      return {
        title: "New Pulse Reply",
        body: `${actorName} replied to your Pulse`,
        url: pulseId ? `/pulse/${pulseId}` : "/pulse",
        tag: `nova-pulse-reply-${pulseId || "pulse"}`,
      };
    case "pulse_repost":
      return {
        title: "Pulse Reposted",
        body: `${actorName} reposted your Pulse`,
        url: pulseId ? `/pulse/${pulseId}` : "/pulse",
        tag: `nova-pulse-repost-${pulseId || "pulse"}`,
      };
    case "pulse_mention":
      return {
        title: "Mentioned in Pulse",
        body: `${actorName} mentioned you in a Pulse`,
        url: pulseId ? `/pulse/${pulseId}` : "/pulse",
        tag: `nova-pulse-mention-${pulseId || "pulse"}`,
      };
    case "new_post":
      return {
        title: actorName,
        body: "Shared a new post on Nova",
        url: postId ? `/post/${postId}` : "/notifications",
        tag: `nova-new-post-${postId || actorId || "post"}`,
      };
    case "new_pulse":
      return {
        title: actorName,
        body: "Posted a new Pulse",
        url: pulseId ? `/pulse/${pulseId}` : "/pulse",
        tag: `nova-new-pulse-${pulseId || actorId || "pulse"}`,
      };
    case "capsule_received":
      return {
        title: "Sealed Time Capsule",
        body: `${actorName} sent you a locked Time Capsule`,
        url: "/capsules",
        tag: `nova-capsule-recv-${actorId || "capsule"}`,
      };
    case "capsule_unlocked":
      return {
        title: "Time Capsule Unlocked!",
        body: "Your sealed Time Capsule is ready to open",
        url: "/capsules",
        tag: "nova-capsule-unlock",
      };
    case "ask_received":
      return {
        title: "New Question on Nova Ask",
        body: `${actorName} asked you a question`,
        url: "/ask",
        tag: "nova-ask-recv",
      };
    case "ask_answered":
      return {
        title: "Your Question Was Answered",
        body: `${actorName} answered your question on Pulse`,
        url: pulseId ? `/pulse/${pulseId}` : "/pulse",
        tag: `nova-ask-ans-${pulseId || "ask"}`,
      };
    default:
      return {
        title: "Nova",
        body: `${actorName} interacted with you`,
        url: "/notifications",
        tag: `nova-notif-${type || "general"}`,
      };
  }
};

export const sendNotificationPush = async ({
  recipient,
  actorDetails,
  type,
  postId,
  pulseId,
  conversationId,
  notificationId,
}) => {
  if (!recipient || !ensureConfigured()) return;

  const actorName =
    actorDetails?.fullName?.trim() ||
    (actorDetails?.username ? `@${actorDetails.username}` : "Someone");

  const copy = getNotificationCopy({
    type,
    actorName,
    postId: postId?.toString?.() || postId,
    pulseId: pulseId?.toString?.() || pulseId,
    actorId: actorDetails?._id?.toString?.() || actorDetails?._id,
    conversationId: conversationId?.toString?.() || conversationId,
  });

  await sendPushToUser(recipient, {
    title: copy.title,
    body: copy.body,
    icon: actorDetails?.profilePicture || "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    tag: copy.tag,
    renotify: type === "message" || type === "comment" || type === "pulse_reply",
    data: {
      url: copy.url,
      type,
      notificationId: notificationId?.toString?.() || notificationId,
      postId: postId?.toString?.() || null,
      userId: actorDetails?._id?.toString?.() || null,
      conversationId: conversationId?.toString?.() || null,
    },
  });
};
