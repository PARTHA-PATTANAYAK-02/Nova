import jwt from "jsonwebtoken";
import { environment } from "../config/environment.js";

export const generateAccessToken = (userId, sessionId = null) => {
  const payload = { userId: userId.toString(), type: "access" };
  if (sessionId) payload.sid = sessionId;
  return jwt.sign(payload, environment.authentication.jwtSecret, {
    expiresIn: "1h",
  });
};

export const generateRefreshToken = (userId, sessionId = null) => {
  const payload = { userId: userId.toString(), type: "refresh" };
  if (sessionId) payload.sid = sessionId;
  return jwt.sign(payload, environment.authentication.jwtSecret, {
    expiresIn: "30d",
  });
};
