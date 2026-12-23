import React, { useEffect, useState } from "react";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark, ChevronRight, Heart, Home, LayoutGrid, MessageCircle, Plus, PlusSquare, LogOut, Search, Compass, Settings, X, User, Trash2,
} from "lucide-react";
import { useBackButtonClose } from "@/hooks/useBackButtonClose";
import {
  HouseIcon,
  CompassIcon,
  SquarePlusIcon,
  MessageCircleIcon,
  BellRingIcon,
  UserIcon,
  SettingsIcon,
  LogOutIcon,
} from "@animateicons/react/lucide";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import CreatePost from "@/components/feed/CreatePost";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from "sonner";
import axios from "axios";
import { setAuthUser } from "@/redux/authSlice";
import { setPosts, setSelectedPost } from "@/redux/postSlice";
import {
  markNotificationsRead,
  dismissModalNotification,
  dismissAllModalNotifications,
  setNotifications,
} from "@/redux/rtnSlice";
import { getDisplayName, getErrorMessage, getProfileCompletion } from "@/lib/utils";
import { apiUrl } from "@/lib/api";

const MobileBottomNav = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useSelector((store) => store.auth);
  const profileComp = getProfileCompletion(user);
  const { likeNotification, unreadCount } = useSelector(
    (store) => store.realTimeNotification,
  );
  const unreadMessageCount = (likeNotification || []).filter(
    (n) => n?.type === "message" && !n?.read
  ).length;
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [profileMenuMounted, setProfileMenuMounted] = useState(false);

  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useBackButtonClose(fabOpen, () => setFabOpen(false));

  // Close radial menu whenever route changes
  useEffect(() => {
    setFabOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Detect virtual keyboard via VisualViewport API
    const handleViewportChange = () => {
      if (window.visualViewport) {
        // If visualViewport height is substantially smaller than window.innerHeight, keyboard is open
        const isKeyboard =
          window.visualViewport.height < window.innerHeight * 0.75;
        setKeyboardOpen(isKeyboard);
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", handleViewportChange);
      window.visualViewport.addEventListener("scroll", handleViewportChange);
    }

    // Also listen to focusin/focusout for input elements on mobile
    const onFocusIn = (e) => {
      if (
        e.target &&
        (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")
      ) {
        setKeyboardOpen(true);
      }
    };
    const onFocusOut = () => {
      // Small timeout to allow keyboard dismiss transition
      setTimeout(() => {
        if (
          !document.activeElement ||
          (document.activeElement.tagName !== "INPUT" &&
            document.activeElement.tagName !== "TEXTAREA")
        ) {
          setKeyboardOpen(false);
        }
      }, 150);
    };

    window.addEventListener("focusin", onFocusIn);
    window.addEventListener("focusout", onFocusOut);

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", handleViewportChange);
        window.visualViewport.removeEventListener("scroll", handleViewportChange);
      }
      window.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  useEffect(() => {
    if (showProfileMenu) {
      requestAnimationFrame(() => setProfileMenuMounted(true));
    } else {
      setProfileMenuMounted(false);
    }
  }, [showProfileMenu]);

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
              ? "invited you to collaborate on a post"
              : n.type === "repost"
                ? "reposted your post"
                : "liked your post";

  const handleNotificationClick = (n) => {
    if (n.type === "message") {
      navigate("/chat", { state: { user: n.userDetails } });
    } else if (n.type === "comment" || n.type === "like" || n.type === "tag" || n.type === "collab" || n.type === "repost") {
      navigate("/", { state: { notificationPostId: n.postId } });
    } else if (n.type === "follow" && n.userId) {
      navigate(`/profile/${n.userId}`);
    } else {
      navigate("/");
    }
  };

  const handleRemoveNotification = (id) => {
    dispatch(dismissModalNotification(id));
    axios
      .patch(apiUrl(`/api/v1/user/notifications/${id}/dismiss-modal`), {}, { withCredentials: true })
      .catch(() => undefined);
  };

  const handleClearAllNotifications = () => {
    if (likeNotification.length === 0) return;
    dispatch(dismissAllModalNotifications());
    axios
      .patch(apiUrl("/api/v1/user/notifications/dismiss-modal-all"), {}, { withCredentials: true })
      .catch(() => undefined);
  };

  const handleNotificationsOpen = (isOpen) => {
    if (isOpen) {
      dispatch(markNotificationsRead());
      axios
        .get(apiUrl("/api/v1/user/notifications?source=modal"), { withCredentials: true })
        .then((res) => {
          if (res.data?.success) {
            dispatch(setNotifications({ notifications: res.data.notifications || [] }));
          }
        })
        .catch(() => undefined);

      axios
        .patch(apiUrl("/api/v1/user/notifications/read"), {}, { withCredentials: true })
        .catch(() => undefined);
    }
  };

  const handleLogout = async () => {
    try {
      const res = await axios.get(apiUrl("/api/v1/user/logout"), {
        withCredentials: true,
      });
      if (res.data.success) {
        dispatch(setAuthUser(null));
        dispatch(setSelectedPost(null));
        dispatch(setPosts([]));
        navigate("/login");
        toast.success(res.data.message);
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Unable to log out. Please try again."));
    }
  };

  const isActive = (path) => location.pathname === path;
  const initial = getDisplayName(user, "U").charAt(0).toUpperCase();

  return (
    <>
      {/* ── RADIAL FAB BACKDROP ──────────────────────────── */}
      <AnimatePresence>
        {fabOpen && (
          <motion.div
            key="nova-fab-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={() => setFabOpen(false)}
            className="md:hidden fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px]"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* ── NOTCHED CURVED BOTTOM NAV (THEME-MATCHED) ────── */}
      <nav
        className={`
          md:hidden fixed bottom-0 inset-x-0 z-50
          transition-transform duration-300 ease-out
          ${
            keyboardOpen
              ? "translate-y-full opacity-0 pointer-events-none"
              : "translate-y-0 opacity-100"
          }
        `}
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          filter: "drop-shadow(0 -8px 22px rgba(0, 0, 0, 0.28))",
        }}
      >
        {/* Solid safe-area extension matching bar surface */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 inset-x-0"
          style={{
            height: "env(safe-area-inset-bottom, 0px)",
            background: "var(--surface)",
          }}
        />

        {/* Curved notched SVG bar background */}
        <div className="relative h-[62px] max-w-md mx-auto">
          <svg
            viewBox="0 0 375 62"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <path
              d="M0,20 Q0,2 18,2 L128,2 C145,2 153,8 158,20 C165,36 175,44 187.5,44 C200,44 210,36 217,20 C222,8 230,2 247,2 L357,2 Q375,2 375,20 L375,62 L0,62 Z"
              fill="var(--surface)"
              stroke="var(--border)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* ── CENTER RADIAL QUICK-ACTION BUBBLES (z-30 ABOVE nav grid!) ── */}
          <div className="pointer-events-none absolute left-1/2 -top-0.5 -translate-x-1/2 z-30 flex items-center justify-center">
            <AnimatePresence>
              {fabOpen &&
                [
                  {
                    key: "explore",
                    label: "Explore",
                    x: -72,
                    y: -52,
                    delay: 0.02,
                    icon: <Search className="size-4.5" strokeWidth={2.2} />,
                    accentClass:
                      "bg-[var(--surface-2)] text-[var(--primary)] border-[var(--primary)]/40",
                    onClick: () => {
                      setFabOpen(false);
                      navigate("/explore");
                    },
                  },
                  {
                    key: "create",
                    label: "New Post",
                    x: 0,
                    y: -90,
                    delay: 0.06,
                    icon: <PlusSquare className="size-4.5" strokeWidth={2.2} />,
                    accentClass:
                      "bg-grad-btn text-white border-white/25",
                    onClick: () => {
                      setFabOpen(false);
                      setOpen(true);
                    },
                  },
                  {
                    key: "chat",
                    label: "Messages",
                    x: 72,
                    y: -52,
                    delay: 0.1,
                    icon: <MessageCircle className="size-4.5" strokeWidth={2.2} />,
                    accentClass:
                      "bg-[var(--surface-2)] text-[var(--foreground)] border-[var(--border)]",
                    onClick: () => {
                      setFabOpen(false);
                      navigate("/chat");
                    },
                  },
                ].map((act) => (
                  <motion.button
                    key={act.key}
                    type="button"
                    aria-label={act.label}
                    title={act.label}
                    onClick={(e) => {
                      e.stopPropagation();
                      act.onClick();
                    }}
                    initial={{ opacity: 0, x: 0, y: 8, scale: 0.35 }}
                    animate={{ opacity: 1, x: act.x, y: act.y, scale: 1 }}
                    exit={{ opacity: 0, x: 0, y: 8, scale: 0.35 }}
                    transition={{
                      type: "spring",
                      stiffness: 420,
                      damping: 26,
                      mass: 0.75,
                      delay: fabOpen ? act.delay : 0,
                    }}
                    whileTap={{ scale: 0.88 }}
                    className="pointer-events-auto absolute flex flex-col items-center gap-1 cursor-pointer outline-none"
                  >
                    <span
                      className={`relative size-11 rounded-full border flex items-center justify-center shadow-[0_12px_28px_-8px_rgba(0,0,0,0.52)] ${act.accentClass}`}
                    >
                      {act.icon}
                      {act.key === "chat" && unreadMessageCount > 0 && (
                        <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold bg-rose-500 text-white border-2 border-[var(--surface)] shadow-sm">
                          {unreadMessageCount > 9 ? "9+" : unreadMessageCount}
                        </span>
                      )}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--surface)]/95 border border-[var(--border)] text-[9.5px] font-semibold text-[var(--foreground)] shadow-sm whitespace-nowrap">
                      {act.label}
                    </span>
                  </motion.button>
                ))}
            </AnimatePresence>

            {/* Center floating `+` ↔ `×` button cradled in the curved notch */}
            <motion.button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowProfileMenu(false);
                setFabOpen((v) => !v);
              }}
              whileTap={{ scale: 0.88 }}
              aria-label={fabOpen ? "Close quick actions" : "Open quick actions"}
              aria-expanded={fabOpen}
              className={`
                pointer-events-auto relative z-30 size-12 -translate-y-2 rounded-full
                flex items-center justify-center cursor-pointer outline-none
                transition-colors duration-200
                ${
                  fabOpen
                    ? "bg-[var(--surface-2)] text-[var(--foreground)] border border-[var(--border)] shadow-[0_10px_26px_-8px_rgba(0,0,0,0.5)]"
                    : "bg-grad-btn text-white border border-white/20 shadow-[0_12px_26px_-6px_var(--glow-strong)]"
                }
              `}
            >
              <motion.span
                animate={{ rotate: fabOpen ? 135 : 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 26 }}
                className="flex items-center justify-center"
              >
                <Plus className="size-5.5" strokeWidth={2.5} />
              </motion.span>
              {!fabOpen && unreadMessageCount > 0 && (
                <span
                  aria-label={`${unreadMessageCount} unread messages`}
                  className="absolute top-0.5 right-0.5 size-2.5 rounded-full bg-rose-500 ring-2 ring-[var(--surface)] animate-pulse"
                />
              )}
            </motion.button>
          </div>

          {/* 5-slot nav grid (empty middle slot reserves space for notch FAB) */}
          <div className="relative z-10 h-full grid grid-cols-5 items-center px-1.5 pt-1">
            {/* 1. HOME */}
            <NavBtn
              to="/"
              active={isActive("/")}
              icon={<HouseIcon size={21} />}
              label="Home"
              onClick={() => {
                setFabOpen(false);
                dispatch(setSelectedPost(null));
              }}
            />

            {/* 2. NOTIFICATIONS */}
            <div className="flex items-center justify-center">
              <Popover onOpenChange={(isOpen) => {
                if (isOpen) setFabOpen(false);
                handleNotificationsOpen(isOpen);
              }}>
                <PopoverTrigger asChild>
                  <button
                    aria-label="Notifications"
                    title="Notifications"
                    className={`
                      relative w-full h-14 flex flex-col items-center justify-center
                      transition-all duration-200 active:scale-90
                      outline-none cursor-pointer
                      ${
                        isActive("/notifications")
                          ? "text-[var(--primary)]"
                          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      }
                    `}
                  >
                    <div className="relative flex items-center justify-center">
                      <BellRingIcon size={21} />
                      {unreadCount > 0 && (
                        <span className="
                          absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center
                          rounded-full px-1 text-[9px] font-bold
                          bg-[var(--primary)] text-white
                          border-2 border-[var(--surface)]
                          shadow-sm
                        ">
                          {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                      )}
                    </div>
                    {isActive("/notifications") && (
                      <span className="mt-1 size-1.5 rounded-full bg-[var(--primary)]" />
                    )}
                  </button>
                </PopoverTrigger>

            <PopoverContent
              side="top"
              align="center"
              sideOffset={14}
              collisionPadding={12}
              className="
                w-[calc(100vw-24px)] max-w-[380px] p-0 mb-1 overflow-hidden
                rounded-2xl border-[var(--border)]
                bg-[var(--surface)]/95 backdrop-blur-xl
                shadow-[0_24px_64px_-16px_rgba(0,0,0,.28),0_8px_24px_-12px_var(--glow)]
                animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-200
              "
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[var(--foreground)]">
                    Notifications
                  </h3>
                  {likeNotification.length > 0 && (
                    <p className="text-[10px] mt-0.5 text-[var(--muted-foreground)]">
                      {likeNotification.length}{" "}
                      {likeNotification.length === 1 ? "notification" : "notifications"}
                    </p>
                  )}
                </div>
                {likeNotification.length > 0 && (
                  <button
                    onClick={handleClearAllNotifications}
                    className="
                      inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg
                      text-[11px] font-medium text-[var(--muted-foreground)]
                      hover:text-[var(--danger)] hover:bg-[var(--danger)]/8
                      active:scale-95 transition-all duration-200 outline-none
                    "
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                    Clear all
                  </button>
                )}
              </div>

              <div className="max-h-[55vh] overflow-y-auto">
                {likeNotification.length === 0 ? (
                  <div className="py-10 px-5 flex flex-col items-center text-center">
                    <div className="size-11 rounded-full bg-[var(--surface-2)] flex items-center justify-center mb-3">
                      <Heart className="size-5 text-[var(--muted-foreground)]" strokeWidth={1.6} />
                    </div>
                    <p className="text-sm font-medium text-[var(--foreground)]">
                      All caught up
                    </p>
                    <p className="text-xs mt-1 text-[var(--muted-foreground)]">
                      No notifications yet
                    </p>
                  </div>
                ) : (
                  likeNotification.map((n, index) => (
                    <div
                      key={n._id}
                      onClick={() => handleNotificationClick(n)}
                      className="
                        group flex items-center gap-3 px-4 py-3 cursor-pointer
                        hover:bg-[var(--surface-2)] transition-all duration-200
                        animate-in fade-in-0 slide-in-from-bottom-1
                      "
                      style={{ animationDelay: `${index * 35}ms` }}
                    >
                      <Avatar className="h-9 w-9 shrink-0">
                        <AvatarImage src={n.userDetails?.profilePicture} />
                        <AvatarFallback>
                          {getDisplayName(n.userDetails, "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-[var(--foreground)] leading-relaxed">
                          <span className="font-semibold">
                            {getDisplayName(n.userDetails, "A user")}
                          </span>{" "}
                          <span className="text-[var(--muted-foreground)]">
                            {getNotificationText(n)}
                          </span>
                        </p>
                      </div>
                      <button
                        aria-label="Remove notification"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveNotification(n._id);
                        }}
                        className="
                          shrink-0 h-7 w-7 rounded-full
                          flex items-center justify-center
                          text-[var(--muted-foreground)] opacity-0 group-hover:opacity-100
                          hover:text-[var(--danger)] hover:bg-[var(--danger)]/8
                          active:scale-90 transition-all duration-200 outline-none
                        "
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="p-2 border-t border-[var(--border)] bg-[var(--surface-2)]/60">
                <button
                  onClick={() => navigate("/notifications")}
                  className="w-full py-2 px-3 text-xs font-semibold text-center rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-all active:scale-[0.98]"
                >
                  Open Notification Center →
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>

          {/* 3. CENTER NOTCH SPACER */}
          <div aria-hidden="true" />

          {/* 4. PROFILE */}
          <NavBtn
            to={`/profile/${user?.username || user?._id}`}
            active={
              isActive(`/profile/${user?.username}`) ||
              isActive(`/profile/${user?._id}`)
            }
            label="Profile"
            onClick={() => setFabOpen(false)}
            icon={
              <span className="relative size-6 flex items-center justify-center">
                <Avatar
                  className={`size-6 transition-all ${
                    isActive(`/profile/${user?.username}`) ||
                    isActive(`/profile/${user?._id}`)
                      ? "ring-2 ring-[var(--primary)] ring-offset-1 ring-offset-[var(--surface)]"
                      : "ring-1 ring-[var(--border)]"
                  }`}
                >
                  <AvatarImage src={user?.profilePicture} />
                  <AvatarFallback className="text-[10px] font-bold">{initial}</AvatarFallback>
                </Avatar>
                {user?.showLastSeen !== false && (
                  <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-[var(--surface)]" />
                )}
              </span>
            }
          />

          {/* 5. SETTINGS / QUICK MENU */}
          <div className="flex items-center justify-center">
            <button
              onClick={() => {
                setFabOpen(false);
                setShowProfileMenu((v) => !v);
              }}
              aria-label="Settings and menu"
              title="Menu"
              className={`
                relative w-full h-14 flex flex-col items-center justify-center
                transition-all duration-200 active:scale-90 outline-none cursor-pointer
                ${
                  showProfileMenu || isActive("/settings")
                    ? "text-[var(--primary)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                }
              `}
            >
              <LayoutGrid className="size-5" strokeWidth={2} />
              {(showProfileMenu || isActive("/settings")) && (
                <span className="mt-1 size-1.5 rounded-full bg-[var(--primary)]" />
              )}
            </button>
          </div>
          </div>
        </div>
      </nav>

      {/* ── PROFILE FLOATING MENU ─────────────── */}
      {showProfileMenu && (
        <>
          <div
            className="md:hidden fixed inset-0 z-40 bg-black/20 backdrop-blur-[2px]"
            onClick={() => setShowProfileMenu(false)}
          />

          <div
            className={`
              md:hidden fixed bottom-[calc(4.2rem+env(safe-area-inset-bottom,0px))] right-2 sm:right-auto sm:left-1/2 sm:translate-x-[6px] z-50
              w-[220px] overflow-hidden rounded-[22px]
              border border-[var(--border)]/60
              bg-[var(--surface)]/90 backdrop-blur-2xl
              shadow-[0_24px_64px_-16px_rgba(0,0,0,.3),0_8px_24px_-12px_var(--glow)]
              origin-bottom-right
              transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]
              ${
                profileMenuMounted
                  ? "opacity-100 scale-100 translate-y-0"
                  : "opacity-0 scale-90 translate-y-3"
              }
            `}
          >
            <button
              type="button"
              onClick={() => {
                navigate(`/profile/${user?.username || user?._id}`);
                setShowProfileMenu(false);
              }}
              className="group w-full px-4 py-3.5 border-b border-[var(--border)]/60 hover:bg-[var(--surface-2)]/70 transition-colors text-left cursor-pointer outline-none"
            >
              <div className="flex items-center gap-3">
                <Avatar className="size-10 ring-1 ring-[var(--border)] group-hover:ring-[var(--primary)]/50 transition-all">
                  <AvatarImage src={user?.profilePicture} />
                  <AvatarFallback>{initial}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--foreground)] truncate">
                    {getDisplayName(user)}
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                    {user?.username ? `@${user.username}` : "View profile"}
                  </p>
                </div>
                <ChevronRight className="size-4 text-[var(--muted-foreground)] group-hover:text-[var(--foreground)] group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
            </button>

            <button
              onClick={() => {
                setShowProfileMenu(false);
                window.dispatchEvent(new CustomEvent("nova:open-command-palette"));
              }}
              className="
                group w-full flex items-center gap-3 px-4 py-3
                text-sm text-[var(--foreground)]
                hover:bg-[var(--surface-2)] transition-all duration-200 outline-none
              "
            >
              <span className="size-8 rounded-lg flex items-center justify-center bg-[var(--surface-2)] group-hover:bg-[var(--primary)]/12 transition-colors duration-200">
                <Search className="size-4" />
              </span>
              <span className="flex-1 text-left font-medium">Quick Search</span>
            </button>

            <button
              onClick={() => {
                navigate(`/profile/${user?.username || user?._id}`, {
                  state: { tab: "saved" },
                });
                setShowProfileMenu(false);
              }}
              className="
                group w-full flex items-center gap-3 px-4 py-3
                text-sm text-[var(--foreground)]
                hover:bg-[var(--surface-2)] transition-all duration-200 outline-none
              "
            >
              <span className="size-8 rounded-lg flex items-center justify-center bg-[var(--surface-2)] group-hover:bg-[var(--primary)]/12 transition-colors duration-200">
                <Bookmark className="size-4" />
              </span>
              <span className="flex-1 text-left font-medium">Saved</span>
            </button>

            <button
              onClick={() => {
                navigate("/settings");
                setShowProfileMenu(false);
              }}
              className="
                group w-full flex items-center gap-3 px-4 py-3
                text-sm text-[var(--foreground)]
                hover:bg-[var(--surface-2)] transition-all duration-200 outline-none
              "
            >
              <span className="size-8 rounded-lg flex items-center justify-center bg-[var(--surface-2)] group-hover:bg-[var(--primary)]/12 transition-colors duration-200">
                <SettingsIcon size={16} />
              </span>
              <span className="flex-1 text-left font-medium">Settings</span>
              {!profileComp.isComplete && (
                <span className="size-2 rounded-full bg-rose-500 animate-pulse ml-auto" />
              )}
            </button>

            <div className="border-t border-[var(--border)]/60 p-1.5">
              <button
                onClick={() => {
                  setShowProfileMenu(false);
                  handleLogout();
                }}
                className="
                  group w-full flex items-center gap-3 px-3 py-2.5
                  rounded-xl text-sm text-[var(--danger)]
                  hover:bg-[var(--danger)]/8
                  transition-all duration-200 active:scale-[.98] outline-none
                "
              >
                <span className="size-8 rounded-lg flex items-center justify-center bg-[var(--danger)]/8 group-hover:bg-[var(--danger)]/12 transition-colors duration-200">
                  <LogOutIcon size={16} />
                </span>
                <span className="font-medium">Logout</span>
              </button>
            </div>
          </div>
        </>
      )}

      <CreatePost open={open} setOpen={setOpen} />
    </>
  );
};

/* ── Unified Nav button helper ───────────────────── */
const NavBtn = ({ to, active, icon, label, onClick }) => {
  return (
    <div className="flex items-center justify-center">
      <Link
        to={to}
        onClick={onClick}
        aria-label={label}
        title={label}
        className={`
          relative w-full h-14 flex flex-col items-center justify-center
          transition-all duration-200 active:scale-90
          outline-none cursor-pointer
          ${active ? "text-[var(--primary)]" : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"}
        `}
      >
        {/* Minimal dot active indicator (matching reference style, theme-matched color) */}
        <div className="flex items-center justify-center">{icon}</div>
        {active && (
          <span className="mt-1 size-1.5 rounded-full bg-[var(--primary)] shadow-[0_0_6px_var(--primary)]" />
        )}
      </Link>
    </div>
  );
};

export default MobileBottomNav;
