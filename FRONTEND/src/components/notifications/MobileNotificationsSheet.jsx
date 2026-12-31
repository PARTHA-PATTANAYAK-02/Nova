import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  ArrowRight,
  AtSign,
  Bell,
  Heart,
  Hourglass,
  Loader2,
  MessageCircle,
  MessageSquareHeart,
  Repeat2,
  Trash2,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { apiUrl } from "@/lib/api";
import { formatCompactTimeAgo, getDisplayName } from "@/lib/utils";
import {
  dismissAllModalNotifications,
  dismissModalNotification,
  markNotificationsRead,
  setNotifications,
} from "@/redux/rtnSlice";
import { useBackButtonClose, useBodyScrollLock } from "@/hooks/useBackButtonClose";

const getNotificationText = (n) =>
  n.type === "comment"
    ? "commented on your post"
    : n.type === "message"
      ? "sent you a message"
      : n.type === "follow"
        ? "started following you"
        : n.type === "tag"
          ? "tagged you in a post"
          : n.type === "collab"
            ? "invited you to collaborate"
            : n.type === "repost"
              ? "reposted your post"
              : n.type === "pulse_like"
                ? "liked your Pulse"
                : n.type === "pulse_reply"
                  ? "replied to your Pulse"
                  : n.type === "pulse_repost"
                    ? "reposted your Pulse"
                    : n.type === "pulse_mention"
                      ? "mentioned you in a Pulse"
                      : n.type === "new_post"
                        ? "shared a new post"
                        : n.type === "new_pulse"
                          ? "posted a new Pulse"
                          : n.type === "capsule_received"
                            ? "sent you a Time Capsule"
                            : n.type === "capsule_unlocked"
                              ? "Time Capsule is ready!"
                              : n.type === "ask_received"
                                ? n.anonymous
                                  ? "asked anonymously"
                                  : "asked you a question"
                                : n.type === "ask_answered"
                                  ? "answered your question"
                                  : "liked your post";

const getTypeBadgeMeta = (type) => {
  switch (type) {
    case "like":
    case "pulse_like":
      return { Icon: Heart, bg: "bg-rose-500", fill: true };
    case "comment":
    case "pulse_reply":
    case "message":
      return { Icon: MessageCircle, bg: "bg-sky-500", fill: false };
    case "follow":
      return { Icon: UserPlus, bg: "bg-emerald-500", fill: false };
    case "tag":
    case "pulse_mention":
      return { Icon: AtSign, bg: "bg-violet-500", fill: false };
    case "collab":
      return { Icon: Users, bg: "bg-indigo-500", fill: false };
    case "repost":
    case "pulse_repost":
      return { Icon: Repeat2, bg: "bg-teal-500", fill: false };
    case "capsule_received":
    case "capsule_unlocked":
      return { Icon: Hourglass, bg: "bg-amber-500", fill: false };
    case "ask_received":
    case "ask_answered":
      return { Icon: MessageSquareHeart, bg: "bg-pink-500", fill: false };
    case "new_pulse":
      return { Icon: Zap, bg: "bg-amber-500", fill: true };
    default:
      return { Icon: Bell, bg: "bg-[var(--primary)]", fill: false };
  }
};

const SHEET_EASE = [0.22, 1, 0.36, 1];

const MobileNotificationsSheet = ({ open, onOpenChange }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { likeNotification = [] } = useSelector(
    (store) => store.realTimeNotification
  );
  const [loading, setLoading] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const dragStartYRef = useRef(null);
  const sheetRef = useRef(null);

  const close = () => onOpenChange(false);

  useBackButtonClose(open, close);
  useBodyScrollLock(open);

  // Immediately clear unread count on open; defer network fetch until after slide-in settles
  useEffect(() => {
    if (!open) return undefined;

    dispatch(markNotificationsRead());
    let active = true;
    const isEmpty = likeNotification.length === 0;
    if (isEmpty) setLoading(true);

    const fetchTimer = setTimeout(() => {
      axios
        .get(apiUrl("/api/v1/user/notifications?source=modal"), {
          withCredentials: true,
        })
        .then((res) => {
          if (active && res.data?.success) {
            dispatch(
              setNotifications({
                notifications: res.data.notifications || [],
              })
            );
          }
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setLoading(false);
        });

      axios
        .patch(
          apiUrl("/api/v1/user/notifications/read"),
          {},
          { withCredentials: true }
        )
        .catch(() => undefined);
    }, 240);

    return () => {
      active = false;
      clearTimeout(fetchTimer);
    };
    // Intentionally run strictly when `open` transitions to true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dispatch]);

  // Lightweight zero-overhead touch swipe-down to dismiss on the handle/header
  const handleTouchStart = (e) => {
    dragStartYRef.current = e.touches?.[0]?.clientY ?? null;
  };

  const handleTouchMove = (e) => {
    if (dragStartYRef.current === null || !sheetRef.current) return;
    const dy = (e.touches?.[0]?.clientY ?? 0) - dragStartYRef.current;
    if (dy > 0) {
      sheetRef.current.style.transition = "none";
      sheetRef.current.style.transform = `translate3d(0, ${dy}px, 0)`;
    }
  };

  const handleTouchEnd = (e) => {
    if (dragStartYRef.current === null || !sheetRef.current) return;
    const dy = (e.changedTouches?.[0]?.clientY ?? 0) - dragStartYRef.current;
    dragStartYRef.current = null;
    sheetRef.current.style.transition = "";
    sheetRef.current.style.transform = "";
    if (dy > 75) close();
  };

  const handleRemove = (e, notificationId) => {
    e.stopPropagation();
    dispatch(dismissModalNotification(notificationId));
    axios
      .patch(
        apiUrl(`/api/v1/user/notifications/${notificationId}/dismiss-modal`),
        {},
        { withCredentials: true }
      )
      .catch(() => undefined);
  };

  const handleClearAll = () => {
    if (likeNotification.length === 0) return;
    setClearingAll(true);
    dispatch(dismissAllModalNotifications());
    axios
      .patch(
        apiUrl("/api/v1/user/notifications/dismiss-modal-all"),
        {},
        { withCredentials: true }
      )
      .catch(() => undefined);
    setTimeout(() => setClearingAll(false), 360);
  };

  const handleItemClick = (n) => {
    close();
    if (n.type === "ask_received") {
      navigate("/ask");
    } else if (n.type === "ask_answered") {
      navigate(n.pulseId ? `/pulse/${n.pulseId}` : "/pulse");
    } else if (n.type === "capsule_received" || n.type === "capsule_unlocked") {
      navigate("/capsules");
    } else if (n.type?.startsWith("pulse_") || n.type === "new_pulse") {
      navigate(n.pulseId ? `/pulse/${n.pulseId}` : "/pulse");
    } else if (n.type === "message") {
      navigate("/chat", { state: { user: n.userDetails } });
    } else if (
      n.type === "comment" ||
      n.type === "like" ||
      n.type === "tag" ||
      n.type === "collab" ||
      n.type === "repost" ||
      n.type === "new_post"
    ) {
      navigate("/", { state: { notificationPostId: n.postId } });
    } else if (n.type === "follow" && n.userId) {
      navigate(`/profile/${n.userId}`);
    } else {
      navigate("/notifications");
    }
  };

  const handleOpenCenter = () => {
    close();
    navigate("/notifications");
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="md:hidden fixed inset-0 z-[10050] flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
        >
          {/* Dimmed backdrop — pure opacity GPU fade */}
          <motion.div
            key="notif-sheet-bg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            onClick={close}
            className="absolute inset-0 bg-black/55 will-change-[opacity]"
          />

          {/* High-FPS GPU-composited bottom sheet */}
          <motion.div
            ref={sheetRef}
            key="notif-sheet-card"
            initial={{ transform: "translate3d(0, 100%, 0)" }}
            animate={{ transform: "translate3d(0, 0, 0)" }}
            exit={{ transform: "translate3d(0, 100%, 0)" }}
            transition={{ duration: 0.24, ease: SHEET_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md max-h-[76dvh] flex flex-col rounded-t-[28px] border-t border-x border-[var(--border)] text-[var(--foreground)] shadow-[0_-8px_22px_rgba(0,0,0,0.36)] overflow-hidden will-change-transform"
            style={{
              background:
                "linear-gradient(to bottom, var(--surface) 0%, color-mix(in oklab, var(--surface) 82%, var(--background)) 100%)",
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
              contain: "layout paint style",
            }}
          >
            {/* Top specular sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
            />

            {/* Swipe-down handle + header area */}
            <div
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className="shrink-0 touch-none"
            >
              <div className="flex justify-center pt-2.5 pb-1">
                <span className="w-10 h-1 rounded-full bg-[var(--muted-foreground)]/35" />
              </div>

              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border)]/70">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="size-8 rounded-xl bg-[var(--primary)]/14 text-[var(--primary)] border border-[var(--primary)]/25 flex items-center justify-center shrink-0">
                    <Bell className="size-4" strokeWidth={2.2} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-bold leading-tight tracking-[-0.01em]">
                      Notifications
                    </h2>
                    <p className="text-[11px] text-[var(--muted-foreground)] leading-tight">
                      {likeNotification.length === 0
                        ? "All caught up"
                        : `${likeNotification.length} recent`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {likeNotification.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-semibold text-rose-500 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/18 active:scale-95 transition-transform cursor-pointer outline-none"
                    >
                      <Trash2 className="size-3" />
                      <span>Clear</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={close}
                    aria-label="Close notifications"
                    className="size-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] bg-[var(--surface-2)]/80 active:scale-90 transition-transform cursor-pointer outline-none"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Body List */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 py-2 space-y-1">
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-[var(--muted-foreground)]">
                  <Loader2 className="size-5 animate-spin text-[var(--primary)]" />
                  <span className="text-xs font-medium">Loading updates…</span>
                </div>
              ) : likeNotification.length === 0 ? (
                <motion.div
                  key="notif-empty-state"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{
                    duration: 0.2,
                    delay: clearingAll ? 0.14 : 0,
                    ease: SHEET_EASE,
                  }}
                  className="py-11 px-4 flex flex-col items-center justify-center text-center gap-2.5"
                >
                  <span className="size-12 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)]/70 flex items-center justify-center text-[var(--muted-foreground)]">
                    <Bell className="size-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      No notifications yet
                    </p>
                    <p className="text-[11.5px] text-[var(--muted-foreground)] mt-0.5">
                      Likes, comments, replies &amp; alerts will appear here.
                    </p>
                  </div>
                </motion.div>
              ) : (
                <AnimatePresence initial={false}>
                  {likeNotification.map((n, idx) => {
                    const isAnon = Boolean(n.anonymous);
                    const displayName = isAnon
                      ? "Anonymous"
                      : getDisplayName(n.userDetails, "User");
                    const { Icon: TypeIcon, bg: badgeBg, fill: badgeFill } =
                      getTypeBadgeMeta(n.type);
                    const compactTime = n.createdAt
                      ? formatCompactTimeAgo(n.createdAt)
                      : "";

                    return (
                      <motion.div
                        key={n._id}
                        exit={{
                          opacity: 0,
                          x: 22,
                          transition: {
                            duration: 0.16,
                            delay: clearingAll ? Math.min(idx * 0.025, 0.1) : 0,
                            ease: [0.4, 0, 1, 1],
                          },
                        }}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleItemClick(n)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleItemClick(n);
                          }
                        }}
                        className="flex items-center gap-3 px-2.5 py-2.5 rounded-2xl hover:bg-[var(--surface-2)]/80 active:bg-[var(--surface-2)] cursor-pointer will-change-transform"
                      >
                        {/* Avatar + colored type badge */}
                        <div className="relative shrink-0">
                          <Avatar className="size-10 ring-1 ring-[var(--border)]">
                            {!isAnon && (
                              <AvatarImage src={n.userDetails?.profilePicture} />
                            )}
                            <AvatarFallback className="text-xs font-semibold">
                              {isAnon ? "?" : displayName.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 size-4.5 rounded-full ${badgeBg} text-white ring-2 ring-[var(--surface)] flex items-center justify-center`}
                          >
                            <TypeIcon
                              className="size-2.5"
                              strokeWidth={2.5}
                              fill={badgeFill ? "currentColor" : "none"}
                            />
                          </span>
                        </div>

                        {/* Text content */}
                        <div className="min-w-0 flex-1 text-left">
                          <p className="text-[12.5px] leading-snug text-[var(--foreground)] line-clamp-2">
                            <span className="font-semibold">{displayName}</span>{" "}
                            <span className="text-[var(--foreground)]/80">
                              {getNotificationText(n)}
                            </span>
                          </p>
                          {compactTime && (
                            <span className="text-[10.5px] font-medium text-[var(--muted-foreground)] mt-0.5 block">
                              {compactTime}
                            </span>
                          )}
                        </div>

                        {/* Dismiss button */}
                        <button
                          type="button"
                          onClick={(e) => handleRemove(e, n._id)}
                          aria-label="Dismiss notification"
                          className="size-7 rounded-full flex items-center justify-center text-[var(--muted-foreground)]/70 hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] active:scale-90 transition-transform shrink-0 cursor-pointer outline-none"
                        >
                          <X className="size-3.5" />
                        </button>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>

            {/* Footer CTA */}
            <div className="px-3.5 pt-2.5 pb-3 border-t border-[var(--border)]/70 shrink-0">
              <button
                type="button"
                onClick={handleOpenCenter}
                className="w-full h-10 rounded-2xl bg-[var(--surface-2)] hover:bg-[var(--primary)]/12 border border-[var(--border)] hover:border-[var(--primary)]/35 text-[12.5px] font-semibold text-[var(--primary)] flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer outline-none"
              >
                <span>Open Notification Center</span>
                <ArrowRight className="size-3.5" strokeWidth={2.4} />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default MobileNotificationsSheet;
