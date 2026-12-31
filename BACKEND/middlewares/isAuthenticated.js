import jwt from "jsonwebtoken";
import { environment } from "../config/environment.js";
import {
  accessTokenCookieOptions,
  clearAuthCookie,
  refreshTokenCookieOptions,
} from "../utils/authCookie.js";
import { generateAccessToken, generateRefreshToken } from "../utils/token.js";
import { User } from "../models/user.model.js";
import {
  findActiveSession,
  getOrCreateSession,
  touchSession,
} from "../utils/session.js";

const isAuthenticated = async (req, res, next) => {
  const token = req.cookies?.token;
  const refreshToken = req.cookies?.refreshToken;

  if (token) {
    try {
      const decode = jwt.verify(token, environment.authentication.jwtSecret);
      if (decode?.userId) {
        if (decode.sid) {
          const session = await findActiveSession(decode.sid, decode.userId);
          if (!session) {
            clearAuthCookie(res);
            return res.status(401).json({
              message: "Session expired. Please log in again.",
              success: false,
            });
          }
          touchSession(session, req);
          req.sessionId = decode.sid;
        }
        req.id = decode.userId;
        return next();
      }
    } catch {
      // Access token expired or invalid; fall through to refresh token verification
    }
  }

  // Attempt silent refresh using the 30-day refreshToken cookie
  if (refreshToken) {
    try {
      const decodeRefresh = jwt.verify(
        refreshToken,
        environment.authentication.jwtSecret,
      );
      if (decodeRefresh?.userId) {
        const userExists = await User.exists({ _id: decodeRefresh.userId });
        if (userExists) {
          let sid = decodeRefresh.sid || null;
          if (sid) {
            const session = await findActiveSession(sid, decodeRefresh.userId);
            if (!session) {
              clearAuthCookie(res);
              return res.status(401).json({
                message: "Session expired. Please log in again.",
                success: false,
              });
            }
            touchSession(session, req);
          } else {
            // Seamlessly upgrade legacy tokens (pre-session-tracking) without spawning
            // duplicate sessions when multiple API requests fire in parallel.
            sid = await getOrCreateSession(decodeRefresh.userId, req);
          }

          const newAccessToken = generateAccessToken(decodeRefresh.userId, sid);
          const newRefreshToken = generateRefreshToken(decodeRefresh.userId, sid);
          res.cookie("token", newAccessToken, accessTokenCookieOptions);
          res.cookie("refreshToken", newRefreshToken, refreshTokenCookieOptions);
          req.id = decodeRefresh.userId;
          req.sessionId = sid;
          return next();
        }
      }
    } catch {
      // Refresh token is expired or invalid
    }
  }

  return res.status(401).json({
    message: "Session expired. Please log in again.",
    success: false,
  });
};

export default isAuthenticated;
