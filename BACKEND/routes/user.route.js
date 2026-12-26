import express from "express";
import {
  editProfile,
  deleteAccount,
  checkUsernameAvailability,
  followOrUnfollow,
  getCurrentUser,
  getActiveSessions,
  getActivityBadges,
  getNotifySubscriptionStatus,
  getPreferenceLists,
  getProfile,
  getSuggestedUsers,
  login,
  logout,
  logoutOtherSessions,
  refreshToken,
  register,
  requestPasswordResetOtp,
  requestRegistrationOtp,
  resetPasswordWithOtp,
  revokeSession,
  searchUsers,
  toggleNotifySubscription,
  verifyPasswordResetOtp,
  verifyRegistrationOtp,
  verifyPassword,
} from "../controllers/user.controller.js";
import isAuthenticated from "../middlewares/isAuthenticated.js";
import upload from "../middlewares/multer.js";
import {
  clearNotifications,
  getNotifications,
  markNotificationsRead,
  removeNotification,
  dismissModalNotification,
  dismissAllModalNotifications,
} from "../controllers/notification.controller.js";
import {
  getPushStatus,
  getVapidPublicKey,
  sendTestPush,
  subscribePush,
  unsubscribePush,
} from "../controllers/push.controller.js";

const router = express.Router();

// Account creation is intentionally split so a user cannot be persisted until
// their deliverable email has completed the OTP step.
router.route("/register/request-otp").post(requestRegistrationOtp);
router.route("/register/verify-otp").post(verifyRegistrationOtp);
router.route("/register").post(register);
router.route("/login").post(login);
router.route("/refresh-token").post(refreshToken).get(refreshToken);
router.route("/me").get(isAuthenticated, getCurrentUser);
router.route("/password/request-otp").post(requestPasswordResetOtp);
router.route("/password/verify-otp").post(verifyPasswordResetOtp);
router.route("/password/reset").post(resetPasswordWithOtp);
router.route("/logout").get(logout);
router.route("/sessions").get(isAuthenticated, getActiveSessions);
router.route("/sessions/logout-others").post(isAuthenticated, logoutOtherSessions);
router.route("/sessions/:sessionId").delete(isAuthenticated, revokeSession);
router.route("/account").delete(isAuthenticated, deleteAccount);
router.route("/username/availability").get(isAuthenticated, checkUsernameAvailability);
router.route("/verify-password").post(isAuthenticated, verifyPassword);
router.route("/push/vapid-public-key").get(isAuthenticated, getVapidPublicKey);
router.route("/push/status").get(isAuthenticated, getPushStatus);
router.route("/push/subscribe").post(isAuthenticated, subscribePush);
router.route("/push/unsubscribe").post(isAuthenticated, unsubscribePush);
router.route("/push/test").post(isAuthenticated, sendTestPush);
router.route("/notify/:id").get(isAuthenticated, getNotifySubscriptionStatus);
router.route("/notify/:id").post(isAuthenticated, toggleNotifySubscription);
router.route("/preferences/lists").get(isAuthenticated, getPreferenceLists);
router.route("/activity-badges").get(isAuthenticated, getActivityBadges);
router.route("/:id/profile").get(isAuthenticated, getProfile);
router
  .route("/profile/edit")
  .post(
    isAuthenticated,
    upload.fields([
      { name: "profilePhoto", maxCount: 1 },
      { name: "coverPhoto", maxCount: 1 },
    ]),
    editProfile,
  );
router.route("/suggested").get(isAuthenticated, getSuggestedUsers);
router.route("/search").get(isAuthenticated, searchUsers);
router.route("/followorunfollow/:id").post(isAuthenticated, followOrUnfollow);
router.route("/notifications").get(isAuthenticated, getNotifications);
router
  .route("/notifications/read")
  .patch(isAuthenticated, markNotificationsRead);
router
  .route("/notifications/clear")
  .delete(isAuthenticated, clearNotifications);
router
  .route("/notifications/dismiss-modal-all")
  .patch(isAuthenticated, dismissAllModalNotifications);
router
  .route("/notifications/:id/dismiss-modal")
  .patch(isAuthenticated, dismissModalNotification);
router.route("/notifications/:id").delete(isAuthenticated, removeNotification);

export default router;
