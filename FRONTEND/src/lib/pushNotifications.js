import axios from "axios";
import { apiUrl } from "./api";

export const isPushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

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

  return { subscribed: true, permission: "granted" };
};

export const disablePushNotifications = async () => {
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
