import crypto from "crypto";
import { Session } from "../models/session.model.js";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const TOUCH_INTERVAL_MS = 5 * 60 * 1000; // Update lastActiveAt at most once per 5 min

export const parseUserAgent = (ua = "") => {
  const userAgent = String(ua || "");

  let os = "Desktop Device";
  if (/Windows NT 10\.0/i.test(userAgent)) os = "Windows 10/11";
  else if (/Windows/i.test(userAgent)) os = "Windows";
  else if (/iPhone/i.test(userAgent)) os = "iPhone (iOS)";
  else if (/iPad/i.test(userAgent)) os = "iPad (iPadOS)";
  else if (/Android/i.test(userAgent)) os = "Android";
  else if (/Macintosh|Mac OS X/i.test(userAgent)) os = "macOS";
  else if (/CrOS/i.test(userAgent)) os = "ChromeOS";
  else if (/Linux/i.test(userAgent)) os = "Linux";

  let browser = "Web Browser";
  if (/Edg\//i.test(userAgent)) browser = "Microsoft Edge";
  else if (/OPR\/|Opera/i.test(userAgent)) browser = "Opera";
  else if (/SamsungBrowser/i.test(userAgent)) browser = "Samsung Internet";
  else if (/Brave/i.test(userAgent)) browser = "Brave";
  else if (/Firefox\//i.test(userAgent)) browser = "Mozilla Firefox";
  else if (/Chrome\//i.test(userAgent) && !/Edg|OPR/i.test(userAgent)) browser = "Google Chrome";
  else if (/Safari\//i.test(userAgent) && !/Chrome/i.test(userAgent)) browser = "Apple Safari";

  let deviceType = "desktop";
  if (/iPad|Tablet/i.test(userAgent)) deviceType = "tablet";
  else if (/iPhone|Android.*Mobile|Mobile/i.test(userAgent)) deviceType = "mobile";

  return { os, browser, deviceType };
};

export const getClientIp = (req) => {
  const forwarded = req?.headers?.["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim().slice(0, 80);
  }
  return String(req?.ip || req?.socket?.remoteAddress || "").slice(0, 80);
};

export const createSession = async (userId, req) => {
  const sessionId = crypto.randomUUID();
  const rawUa = String(req?.headers?.["user-agent"] || "").slice(0, 350);
  const { os, browser, deviceType } = parseUserAgent(rawUa);
  const ip = getClientIp(req);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  await Session.create({
    user: userId,
    sessionId,
    os,
    browser,
    deviceType,
    userAgent: rawUa,
    ip,
    lastActiveAt: now,
    expiresAt,
  });

  return sessionId;
};

export const findActiveSession = async (sessionId, userId) => {
  if (!sessionId || !userId) return null;
  return Session.findOne({
    sessionId,
    user: userId,
    expiresAt: { $gt: new Date() },
  }).lean();
};

export const touchSession = (session, req) => {
  if (!session?.sessionId) return;
  const now = Date.now();
  const last = session.lastActiveAt ? new Date(session.lastActiveAt).getTime() : 0;
  if (now - last < TOUCH_INTERVAL_MS) return;

  const update = {
    lastActiveAt: new Date(now),
    expiresAt: new Date(now + SESSION_TTL_MS),
  };
  if (req) {
    const ip = getClientIp(req);
    if (ip) update.ip = ip;
  }

  Session.updateOne({ _id: session._id }, { $set: update }).catch(() => {});
};

export const revokeSessionById = async (sessionId, userId) => {
  if (!sessionId) return { deletedCount: 0 };
  const query = userId ? { sessionId, user: userId } : { sessionId };
  return Session.deleteOne(query);
};

export const revokeOtherSessions = async (userId, keepSessionId) => {
  const query = keepSessionId
    ? { user: userId, sessionId: { $ne: keepSessionId } }
    : { user: userId };
  return Session.deleteMany(query);
};

export const getActiveSessionsForUser = async (userId, currentSessionId) => {
  const sessions = await Session.find({
    user: userId,
    expiresAt: { $gt: new Date() },
  })
    .sort({ lastActiveAt: -1 })
    .lean();

  return sessions.map((s) => ({
    sessionId: s.sessionId,
    os: s.os,
    browser: s.browser,
    deviceType: s.deviceType,
    ip: s.ip,
    createdAt: s.createdAt,
    lastActiveAt: s.lastActiveAt,
    isCurrent: Boolean(currentSessionId && s.sessionId === currentSessionId),
  }));
};
