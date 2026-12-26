import axios from "axios";
import { apiUrl } from "./api";

const PUSH_OPT_OUT_KEY = "nova_push_opted_out";

export const isPushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

export const isBrowserNotificationSupported = () =>
  typeof window !== "undefined" && "Notification" in window;

export const isPushOptedOut = () => {
  try {
    return localStorage.getItem(PUSH_OPT_OUT_KEY) === "true";
  } catch {
    return false;
  }
};

export const isStandaloneApp = () => {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator?.standalone === true
  );
};

export const isIosDevice = () => {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !window.MSStream
  );
};

export const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

export const getCurrentPushSubscription = async () => {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
};

export const fetchPushStatus = async () => {
  if (!isPushSupported()) {
    return {
      supported: false,
      permission: "unsupported",
      configured: false,
      subscribed: false,
      subscribedCount: 0,
    };
  }

  const permission = Notification.permission;
  const currentSub = await getCurrentPushSubscription();
  const endpointParam = currentSub?.endpoint
    ? `?endpoint=${encodeURIComponent(currentSub.endpoint)}`
    : "";

  const res = await axios.get(apiUrl(`/api/v1/user/push/status${endpointParam}`), {
    withCredentials: true,
  });

  return {
    supported: true,
    permission,
    configured: Boolean(res.data?.configured),
    subscribed: Boolean(currentSub && res.data?.subscribed),
    subscribedCount: Number(res.data?.subscribedCount || 0),
  };
};

export const enablePushNotifications = async () => {
  if (!isPushSupported()) {
    throw new Error("Push notifications are not supported in this browser.");
  }

  // Ask permission first (must run inside a user gesture handler)
  const permission =
    Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();

  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked. Enable them in your browser site settings."
        : "Notification permission was dismissed.",
    );
  }

  // Fetch server VAPID public key
  const keyRes = await axios.get(apiUrl("/api/v1/user/push/vapid-public-key"), {
    withCredentials: true,
  });

  if (!keyRes.data?.configured || !keyRes.data?.publicKey) {
    throw new Error("Push notifications are not configured on the server yet.");
  }

  const registration = await navigator.serviceWorker.ready;
  const expectedKey = urlBase64ToUint8Array(keyRes.data.publicKey);
  let subscription = await registration.pushManager.getSubscription();

  // If an existing subscription was created with a different/old VAPID key,
  // replace it so production Web Push doesn't fail silently with 401/403.
  if (subscription?.options?.applicationServerKey) {
    const existingBytes = new Uint8Array(subscription.options.applicationServerKey);
    const keyMismatch =
      existingBytes.length !== expectedKey.length ||
      existingBytes.some((byte, idx) => byte !== expectedKey[idx]);
    if (keyMismatch) {
      await subscription.unsubscribe().catch(() => {});
      subscription = null;
    }
  }

  if (!subscription) {
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedKey,
      });
    } catch (subErr) {
      const msg = String(subErr?.message || subErr || "");
      const isPushServiceError =
        subErr?.name === "AbortError" || /push service error/i.test(msg);

      if (isPushServiceError) {
        // Retry once after ensuring no stale subscription is stuck
        await new Promise((resolve) => setTimeout(resolve, 400));
        const stale = await registration.pushManager.getSubscription().catch(() => null);
        if (stale) await stale.unsubscribe().catch(() => {});
        try {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: expectedKey,
          });
        } catch {
          const isBrave = Boolean(navigator.brave);
          throw new Error(
            isBrave
              ? "In Brave: enable 'Use Google services for push messaging' in brave://settings/privacy, then restart and try again."
              : "Browser push service blocked. Try disabling Incognito/VPN or use Chrome/Edge (if in Brave, enable Google push messaging in Privacy settings).",
          );
        }
      } else {
        throw subErr;
      }
    }
  }

  const subJson = subscription.toJSON();
  await axios.post(
    apiUrl("/api/v1/user/push/subscribe"),
    {
      endpoint: subJson.endpoint,
      keys: subJson.keys,
    },
    { withCredentials: true },
  );

  try {
    localStorage.removeItem(PUSH_OPT_OUT_KEY);
  } catch {
    // Ignore storage errors
  }

  return { subscribed: true, permission: "granted" };
};

export const syncPushSubscriptionIfGranted = async () => {
  if (!isPushSupported() || isPushOptedOut()) return { synced: false };
  if (Notification.permission !== "granted") return { synced: false };

  try {
    const keyRes = await axios.get(apiUrl("/api/v1/user/push/vapid-public-key"), {
      withCredentials: true,
    });
    if (!keyRes.data?.configured || !keyRes.data?.publicKey) {
      return { synced: false, reason: "not_configured" };
    }

    const registration = await navigator.serviceWorker.ready;
    const expectedKey = urlBase64ToUint8Array(keyRes.data.publicKey);
    let subscription = await registration.pushManager.getSubscription();

    if (subscription?.options?.applicationServerKey) {
      const existingBytes = new Uint8Array(subscription.options.applicationServerKey);
      const keyMismatch =
        existingBytes.length !== expectedKey.length ||
        existingBytes.some((byte, idx) => byte !== expectedKey[idx]);
      if (keyMismatch) {
        await subscription.unsubscribe().catch(() => {});
        subscription = null;
      }
    }

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedKey,
      });
    }

    const subJson = subscription.toJSON();
    await axios.post(
      apiUrl("/api/v1/user/push/subscribe"),
      {
        endpoint: subJson.endpoint,
        keys: subJson.keys,
      },
      { withCredentials: true },
    );

    return { synced: true };
  } catch {
    return { synced: false, reason: "error" };
  }
};

export const requestNotificationAccess = async () => {
  if (!isBrowserNotificationSupported()) {
    throw new Error("Notifications are not supported in this browser.");
  }

  if (isPushSupported()) {
    const permission =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();

    if (permission !== "granted") {
      throw new Error(
        permission === "denied"
          ? "Notifications are blocked. Enable them in your browser site settings."
          : "Notification permission was dismissed.",
      );
    }

    try {
      localStorage.removeItem(PUSH_OPT_OUT_KEY);
    } catch {
      // Ignore storage errors
    }

    const syncResult = await syncPushSubscriptionIfGranted();
    return {
      permission: "granted",
      subscribed: Boolean(syncResult.synced),
      reason: syncResult.reason || null,
    };
  }

  const permission =
    Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked. Enable them in your browser site settings."
        : "Notification permission was dismissed.",
    );
  }
  return { permission: "granted", subscribed: false, reason: "push_unsupported" };
};

const buildSocketNotificationCopy = (notification) => {
  const actorDetails = notification?.userDetails;
  const actorName =
    actorDetails?.fullName?.trim() ||
    (actorDetails?.username ? `@${actorDetails.username}` : "Someone");
  const actorId = notification?.userId || actorDetails?._id;
  const postId = notification?.postId;
  const pulseId = notification?.pulseId;

  switch (notification?.type) {
    case "message":
      return {
        title: actorName,
        body: "Sent you a new message",
        url: "/chat",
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
        tag: `nova-notif-${notification?.type || "general"}`,
      };
  }
};

export const showBackgroundTabNotification = async (notification) => {
  if (!notification || !isBrowserNotificationSupported() || isPushOptedOut()) return;
  if (Notification.permission !== "granted") return;

  // Only show an OS notification when Nova is NOT the actively focused tab/app
  const isActivelyViewing =
    document.visibilityState === "visible" &&
    (typeof document.hasFocus !== "function" || document.hasFocus());
  if (isActivelyViewing) return;

  const copy = buildSocketNotificationCopy(notification);
  const icon = notification?.userDetails?.profilePicture || "/pwa-192x192.png";
  const options = {
    body: copy.body,
    icon,
    badge: "/pwa-192x192.png",
    tag: copy.tag,
    // Keep same tag & quiet replacement so if Web Push also fires for this event
    // it merges cleanly without creating duplicate banners.
    renotify: false,
    data: { url: copy.url, type: notification.type },
  };

  try {
    const registration =
      "serviceWorker" in navigator
        ? await navigator.serviceWorker.getRegistration()
        : null;
    if (registration?.showNotification) {
      await registration.showNotification(copy.title, options);
      return;
    }
    const osNotif = new Notification(copy.title, options);
    osNotif.onclick = () => {
      window.focus();
      if (copy.url && window.location.pathname !== copy.url) {
        window.location.assign(copy.url);
      }
      osNotif.close();
    };
  } catch {
    // Ignore notification permission race or restricted environment errors
  }
};

export const disablePushNotifications = async () => {
  try {
    localStorage.setItem(PUSH_OPT_OUT_KEY, "true");
  } catch {
    // Ignore storage errors
  }
  const subscription = await getCurrentPushSubscription();
  if (subscription) {
    const endpoint = subscription.endpoint;
    await axios
      .post(
        apiUrl("/api/v1/user/push/unsubscribe"),
        { endpoint },
        { withCredentials: true },
      )
      .catch(() => {});
    await subscription.unsubscribe().catch(() => {});
  }
  return { subscribed: false };
};

export const sendTestPushNotification = async () => {
  const res = await axios.post(
    apiUrl("/api/v1/user/push/test"),
    {},
    { withCredentials: true },
  );
  return res.data;
};
