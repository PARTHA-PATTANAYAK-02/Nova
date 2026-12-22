import { PushSubscription } from "../models/pushSubscription.model.js";
import {
  getPublicVapidKey,
  isPushConfigured,
  sendPushToUser,
} from "../utils/webPush.js";

export const getVapidPublicKey = async (req, res) => {
  const publicKey = getPublicVapidKey();
  return res.status(200).json({
    success: true,
    configured: Boolean(publicKey),
    publicKey,
  });
};

export const getPushStatus = async (req, res) => {
  try {
    const endpoint = req.query.endpoint?.toString().trim();
    const configured = isPushConfigured();
    const subscribedCount = await PushSubscription.countDocuments({
      user: req.id,
    });
    const deviceSubscribed = endpoint
      ? Boolean(
          await PushSubscription.exists({
            user: req.id,
            endpoint,
          }),
        )
      : false;

    return res.status(200).json({
      success: true,
      configured,
      subscribedCount,
      subscribed: deviceSubscribed,
    });
  } catch (error) {
    console.error("getPushStatus error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to check push notification status",
    });
  }
};

export const subscribePush = async (req, res) => {
  try {
    if (!isPushConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Push notifications are not configured on the server yet.",
      });
    }

    const { endpoint, keys } = req.body || {};
    if (
      !endpoint ||
      typeof endpoint !== "string" ||
      !keys?.p256dh ||
      !keys?.auth
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid push subscription payload.",
      });
    }

    const userAgent = (req.headers["user-agent"] || "").slice(0, 300);

    await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        user: req.id,
        endpoint,
        keys: {
          p256dh: keys.p256dh,
          auth: keys.auth,
        },
        userAgent,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    return res.status(201).json({
      success: true,
      message: "Push notifications enabled on this device.",
    });
  } catch (error) {
    console.error("subscribePush error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to save push subscription.",
    });
  }
};

export const unsubscribePush = async (req, res) => {
  try {
    const { endpoint } = req.body || {};
    if (!endpoint || typeof endpoint !== "string") {
      return res.status(400).json({
        success: false,
        message: "Subscription endpoint is required.",
      });
    }

    await PushSubscription.deleteOne({ user: req.id, endpoint });

    return res.status(200).json({
      success: true,
      message: "Push notifications disabled on this device.",
    });
  } catch (error) {
    console.error("unsubscribePush error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to remove push subscription.",
    });
  }
};

export const sendTestPush = async (req, res) => {
  try {
    if (!isPushConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Push notifications are not configured on the server yet.",
      });
    }

    const result = await sendPushToUser(req.id, {
      title: "Nova Push Active",
      body: "You'll now receive messages and alerts even when Nova is closed.",
      icon: "/pwa-192x192.png",
      badge: "/pwa-192x192.png",
      tag: "nova-test-push",
      data: { url: "/notifications", type: "test" },
    });

    if (result.sent === 0) {
      return res.status(400).json({
        success: false,
        message: "No active push device found. Please enable notifications first.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Test notification sent to ${result.sent} device(s).`,
    });
  } catch (error) {
    console.error("sendTestPush error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send test notification.",
    });
  }
};
