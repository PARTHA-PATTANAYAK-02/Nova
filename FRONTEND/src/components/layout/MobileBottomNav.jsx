import React, { useEffect, useState, useSyncExternalStore } from "react";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell, Bookmark, ChevronRight, CircleFadingPlus, Film, Hourglass, LayoutGrid, MessageCircle, MessageSquareHeart, Plus, PlusSquare, Search, Zap,
} from "lucide-react";
import { useBackButtonClose } from "@/hooks/useBackButtonClose";
import {
  HouseIcon,
  SettingsIcon,
  LogOutIcon,
} from "@animateicons/react/lucide";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import CreatePost from "@/components/feed/CreatePost";
import CreateStoryDialog from "@/components/feed/CreateStoryDialog";
import { toast } from "sonner";
import axios from "axios";
import { setAuthUser } from "@/redux/authSlice";
import { setPosts, setSelectedPost } from "@/redux/postSlice";
import { markNotificationsRead } from "@/redux/rtnSlice";
import { getDisplayName, getErrorMessage, getProfileCompletion } from "@/lib/utils";
import { apiUrl } from "@/lib/api";
import {
  getActivityBadgesSnapshot,
  subscribeActivityBadges,
} from "@/lib/activityBadges";
import {
  getPwaUpdateSnapshot,
  subscribePwaUpdate,
} from "@/components/common/PwaManager";

const NOTCH_GLASS_PATH =
  "M1,24 Q1,1 24,1 L126,1 C144,1 151,7 157,20 C164,37 174,45 187.5,45 C201,45 211,37 218,20 C224,7 231,1 249,1 L351,1 Q374,1 374,24 L374,40 Q374,63 351,63 L24,63 Q1,63 1,40 Z";

const NOTCH_MASK_DATA_URI = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 375 64' preserveAspectRatio='none'><path d='${NOTCH_GLASS_PATH}' fill='#000'/></svg>`,
)}")`;

const MobileBottomNav = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useSelector((store) => store.auth);
  const profileComp = getProfileCompletion(user);
  const activityBadges = useSyncExternalStore(
    subscribeActivityBadges,
    getActivityBadgesSnapshot,
  );
  const pwaUpdateAvailable = useSyncExternalStore(
    subscribePwaUpdate,
    getPwaUpdateSnapshot,
  );
  const { likeNotification, unreadCount } = useSelector(
    (store) => store.realTimeNotification,
  );
  const unreadMessageCount = (likeNotification || []).filter(
    (n) => n?.type === "message" && !n?.read
  ).length;
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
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

  const handleOpenNotifications = () => {
    setShowProfileMenu(false);
    if (unreadCount > 0) {
      dispatch(markNotificationsRead());
      axios
        .patch(apiUrl("/api/v1/user/notifications/read"), {}, { withCredentials: true })
        .catch(() => undefined);
    }
    navigate("/notifications");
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
            transition={{ duration: 0.14, ease: "easeOut" }}
            onClick={() => setFabOpen(false)}
            className="md:hidden fixed inset-0 z-40 bg-black/45 will-change-[opacity]"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* ── FLOATING FROSTED-GLASS BOTTOM NAV (THEME-MATCHED) ────── */}
      <nav
        className={`
          md:hidden fixed bottom-0 inset-x-0 z-50 px-3
          pointer-events-none
          transition-transform duration-300 ease-out
          ${
            keyboardOpen
              ? "translate-y-[calc(100%+2rem)] opacity-0"
              : "translate-y-0 opacity-100"
          }
        `}
        style={{
          paddingBottom: "calc(0.65rem + env(safe-area-inset-bottom, 0px))",
        }}
      >
        {/* Curved-notch frosted glass pill wrapper (shadow isolated from animated FAB!) */}
        <div className="pointer-events-auto relative h-[64px] max-w-md mx-auto">
          {/* Isolated static drop-shadow layer matching the curved notch */}
          <svg
            viewBox="0 0 375 64"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{
              filter: "drop-shadow(0 10px 20px rgba(0, 0, 0, 0.4))",
              transform: "translateZ(0)",
            }}
            aria-hidden="true"
          >
            <path d={NOTCH_GLASS_PATH} fill="rgba(0, 0, 0, 0.01)" />
          </svg>

          {/* Real translucent frosted-glass layer clipped to the curved notch shape */}
          <div
            aria-hidden="true"
            className="absolute inset-0 backdrop-blur-md pointer-events-none"
            style={{
              background:
                "linear-gradient(to bottom, color-mix(in oklab, var(--surface) 76%, transparent) 0%, color-mix(in oklab, var(--surface) 92%, transparent) 48%, color-mix(in oklab, var(--surface) 65%, var(--background)) 100%)",
              WebkitMaskImage: NOTCH_MASK_DATA_URI,
              maskImage: NOTCH_MASK_DATA_URI,
              WebkitMaskSize: "100% 100%",
              maskSize: "100% 100%",
              WebkitMaskRepeat: "no-repeat",
              maskRepeat: "no-repeat",
              transform: "translateZ(0)",
              contain: "paint layout",
            }}
          />

          {/* Subtle curved glass border & top specular highlight tracing the notch */}
          <svg
            viewBox="0 0 375 64"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="novaGlassEdge" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
                <stop offset="45%" stopColor="rgba(255,255,255,0.12)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.08)" />
              </linearGradient>
            </defs>
            <path
              d={NOTCH_GLASS_PATH}
              fill="none"
              stroke="url(#novaGlassEdge)"
              strokeWidth="1.2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* ── CENTER RADIAL CREATE BUBBLES (z-30 ABOVE nav grid!) ── */}
          <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 z-30 flex flex-col items-center">
            <AnimatePresence>
              {fabOpen &&
                [
                  {
                    key: "story",
                    label: "Story",
                    x: -74,
                    y: -68,
                    delay: 0.01,
                    icon: <CircleFadingPlus className="size-4.5" strokeWidth={2.2} />,
                    accentClass:
                      "text-[var(--primary)] border-[var(--primary)]/45",
                    isPrimary: false,
                    onClick: () => {
                      setFabOpen(false);
                      setStoryOpen(true);
                    },
                  },
                  {
                    key: "create",
                    label: "New Post",
                    x: 0,
                    y: -104,
                    delay: 0.025,
                    icon: <PlusSquare className="size-4.5" strokeWidth={2.2} />,
                    accentClass:
                      "bg-grad-btn text-white border-white/30",
                    isPrimary: true,
                    onClick: () => {
                      setFabOpen(false);
                      setOpen(true);
                    },
                  },
                  {
                    key: "pulse",
                    label: "Pulse",
                    x: 74,
                    y: -68,
                    delay: 0.04,
                    icon: <Zap className="size-4.5" strokeWidth={2.2} />,
                    accentClass:
                      "text-amber-400 border-amber-400/45",
                    isPrimary: false,
                    onClick: () => {
                      setFabOpen(false);
                      navigate("/pulse");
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
                    initial={{ opacity: 0, x: 0, y: 0, scale: 0.45 }}
                    animate={{ opacity: 1, x: act.x, y: act.y, scale: 1 }}
                    exit={{ opacity: 0, x: 0, y: 0, scale: 0.45 }}
                    transition={{
                      type: "spring",
                      stiffness: 480,
                      damping: 32,
                      mass: 0.7,
                      delay: fabOpen ? act.delay : 0,
                    }}
                    whileTap={{ scale: 0.9 }}
                    className="pointer-events-auto absolute top-0 flex flex-col items-center gap-1 cursor-pointer outline-none will-change-[transform,opacity]"
                  >
                    <span
                      className={`relative size-11 rounded-full border flex items-center justify-center shadow-[0_8px_18px_-6px_rgba(0,0,0,0.45)] ${act.accentClass}`}
                      style={
                        act.isPrimary
                          ? undefined
                          : {
                              background:
                                "color-mix(in oklab, var(--surface) 92%, var(--background))",
                            }
                      }
                    >
                      {act.icon}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full border border-[var(--border)]/80 text-[9.5px] font-semibold text-[var(--foreground)] shadow-sm whitespace-nowrap"
                      style={{
                        background:
                          "color-mix(in oklab, var(--surface) 94%, var(--background))",
                      }}
                    >
                      {act.label}
                    </span>
                  </motion.button>
                ))}
            </AnimatePresence>

            {/* Center glowing `+` ↔ `×` button cradled cleanly inside the curved notch */}
            <motion.button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowProfileMenu(false);
                setFabOpen((v) => !v);
              }}
              whileTap={{ scale: 0.9 }}
              aria-label={fabOpen ? "Close create menu" : "Open create menu"}
              aria-expanded={fabOpen}
              className={`
                pointer-events-auto relative z-30 -translate-y-[13px] size-[50px] rounded-full
                flex items-center justify-center cursor-pointer outline-none
                transition-colors duration-200
                ${
                  fabOpen
                    ? "bg-[var(--surface-2)]/95 text-[var(--foreground)] border border-[var(--border)] backdrop-blur-xl shadow-[0_10px_24px_-6px_rgba(0,0,0,0.45)]"
                    : "bg-grad-btn text-white border border-white/30 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.45),0_10px_26px_-4px_var(--glow-strong)]"
                }
              `}
            >
              <motion.span
                animate={{ rotate: fabOpen ? 135 : 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 26 }}
                className="flex items-center justify-center"
              >
                <Plus className="size-6" strokeWidth={2.5} />
              </motion.span>
            </motion.button>
          </div>

          {/* 5-slot nav grid */}
          <div className="relative z-10 h-full grid grid-cols-5 items-center px-1">
            {/* 1. HOME */}
            <NavBtn
              to="/"
              active={isActive("/")}
              icon={<HouseIcon size={20} />}
              label="Home"
              onClick={() => {
                setFabOpen(false);
                dispatch(setSelectedPost(null));
              }}
            />

            {/* 2. REELS */}
            <NavBtn
              to="/reels"
              active={isActive("/reels")}
              icon={<Film className="size-[19px]" strokeWidth={2} />}
              label="Reels"
              onClick={() => {
                setFabOpen(false);
                setShowProfileMenu(false);
              }}
            />

            {/* 3. CENTER NOTCH SPACER */}
            <div aria-hidden="true" />

            {/* 4. EXPLORE */}
            <NavBtn
              to="/explore"
              active={
                isActive("/explore") ||
                isActive("/search") ||
                location.pathname.startsWith("/explore/tags/") ||
                location.pathname.startsWith("/tag/")
              }
              icon={<Search className="size-[19px]" strokeWidth={2} />}
              label="Explore"
              onClick={() => {
                setFabOpen(false);
                setShowProfileMenu(false);
              }}
            />

            {/* 5. MENU */}
            <div className="h-full flex items-center justify-center">
              <button
                onClick={() => {
                  setFabOpen(false);
                  setShowProfileMenu((v) => !v);
                }}
                aria-label="Settings and menu"
                title="Menu"
                className={`
                  relative w-full h-full flex flex-col items-center justify-center gap-[3px] pb-[4px]
                  transition-all duration-200 active:scale-90 outline-none focus:outline-none focus-visible:outline-none focus-visible:!shadow-none [-webkit-tap-highlight-color:transparent] cursor-pointer
                  ${
                    showProfileMenu || isActive("/settings") || isActive("/notifications")
                      ? "text-[var(--primary)]"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }
                `}
              >
                <span className="relative flex items-center justify-center">
                  <LayoutGrid className="size-[19px]" strokeWidth={2} />
                  {(unreadCount > 0 || unreadMessageCount > 0 || activityBadges.readyCapsules > 0 || activityBadges.pendingAsks > 0 || pwaUpdateAvailable) && (
                    <span
                      aria-label="Unread alerts"
                      className="absolute -top-1 -right-1 size-2.5 rounded-full bg-rose-500 ring-2 ring-[var(--surface)] animate-pulse"
                    />
                  )}
                </span>
                <span className="text-[10px] font-semibold tracking-[-0.01em] leading-none">
                  Menu
                </span>
                {(showProfileMenu || isActive("/settings") || isActive("/notifications")) && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[3px] w-5 h-[3px] rounded-full bg-[var(--primary)] shadow-[0_0_10px_var(--primary)]"
                  />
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
            className="md:hidden fixed inset-0 z-40 bg-black/30"
            onClick={() => setShowProfileMenu(false)}
          />

          <div
            className={`
              md:hidden fixed bottom-[calc(5.2rem+env(safe-area-inset-bottom,0px))] right-3 sm:right-auto sm:left-1/2 sm:translate-x-[6px] z-50
              w-[220px] max-h-[calc(100dvh-7rem)] overflow-y-auto no-scrollbar rounded-[24px]
              border border-[var(--border)]/80
              backdrop-blur-md
              shadow-[0_20px_48px_-14px_rgba(0,0,0,.38),0_6px_18px_-10px_var(--glow)]
              origin-bottom-right
              transition-[opacity,transform] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,opacity]
              ${
                profileMenuMounted
                  ? "opacity-100 scale-100 translate-y-0"
                  : "opacity-0 scale-90 translate-y-3"
              }
            `}
            style={{
              background:
                "linear-gradient(to bottom, color-mix(in oklab, var(--surface) 88%, transparent) 0%, color-mix(in oklab, var(--surface) 96%, var(--background)) 100%)",
            }}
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
                navigate("/pulse");
                setShowProfileMenu(false);
              }}
              className="
                group w-full flex items-center gap-3 px-4 py-3
                text-sm text-[var(--foreground)]
                hover:bg-[var(--surface-2)] transition-all duration-200 outline-none
              "
            >
              <span className="size-8 rounded-lg flex items-center justify-center bg-[var(--surface-2)] group-hover:bg-[var(--primary)]/12 transition-colors duration-200">
                <Zap className="size-4 text-[var(--primary)]" />
              </span>
              <span className="flex-1 text-left font-medium">Nova Pulse</span>
            </button>

            <button
              onClick={() => {
                navigate("/capsules");
                setShowProfileMenu(false);
              }}
              className="
                group w-full flex items-center gap-3 px-4 py-3
                text-sm text-[var(--foreground)]
                hover:bg-[var(--surface-2)] transition-all duration-200 outline-none
              "
            >
              <span className="size-8 rounded-lg flex items-center justify-center bg-[var(--surface-2)] group-hover:bg-[var(--primary)]/12 transition-colors duration-200">
                <Hourglass className="size-4 text-amber-400" />
              </span>
              <span className="flex-1 text-left font-medium">Time Capsules</span>
              {activityBadges.readyCapsules > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold bg-amber-500 text-black shadow-sm">
                  {activityBadges.readyCapsules > 9 ? "9+" : activityBadges.readyCapsules}
                </span>
              )}
            </button>

            <button
              onClick={() => {
                navigate("/ask");
                setShowProfileMenu(false);
              }}
              className="
                group w-full flex items-center gap-3 px-4 py-3
                text-sm text-[var(--foreground)]
                hover:bg-[var(--surface-2)] transition-all duration-200 outline-none
              "
            >
              <span className="size-8 rounded-lg flex items-center justify-center bg-[var(--surface-2)] group-hover:bg-[var(--primary)]/12 transition-colors duration-200">
                <MessageSquareHeart className="size-4 text-pink-400" />
              </span>
              <span className="flex-1 text-left font-medium">Nova Ask</span>
              {activityBadges.pendingAsks > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold bg-pink-500 text-white shadow-sm">
                  {activityBadges.pendingAsks > 9 ? "9+" : activityBadges.pendingAsks}
                </span>
              )}
            </button>

            <button
              onClick={() => {
                navigate("/chat");
                setShowProfileMenu(false);
              }}
              className="
                group w-full flex items-center gap-3 px-4 py-3
                text-sm text-[var(--foreground)]
                hover:bg-[var(--surface-2)] transition-all duration-200 outline-none
              "
            >
              <span className="size-8 rounded-lg flex items-center justify-center bg-[var(--surface-2)] group-hover:bg-[var(--primary)]/12 transition-colors duration-200">
                <MessageCircle className="size-4 text-sky-400" />
              </span>
              <span className="flex-1 text-left font-medium">Messages</span>
              {unreadMessageCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold bg-rose-500 text-white shadow-sm">
                  {unreadMessageCount > 9 ? "9+" : unreadMessageCount}
                </span>
              )}
            </button>

            <button
              onClick={handleOpenNotifications}
              className="
                group w-full flex items-center gap-3 px-4 py-3
                text-sm text-[var(--foreground)]
                hover:bg-[var(--surface-2)] transition-all duration-200 outline-none
              "
            >
              <span className="size-8 rounded-lg flex items-center justify-center bg-[var(--surface-2)] group-hover:bg-[var(--primary)]/12 transition-colors duration-200">
                <Bell className="size-4" />
              </span>
              <span className="flex-1 text-left font-medium">Notifications</span>
              {unreadCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold bg-rose-500 text-white shadow-sm">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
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
              {pwaUpdateAvailable ? (
                <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] font-bold text-rose-400">
                  <span className="size-2 rounded-full bg-rose-500 animate-pulse" />
                  Update
                </span>
              ) : (
                !profileComp.isComplete && (
                  <span className="size-2 rounded-full bg-rose-500 animate-pulse ml-auto" />
                )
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
      {storyOpen && (
        <CreateStoryDialog
          open={storyOpen}
          onOpenChange={setStoryOpen}
          onCreated={() =>
            window.dispatchEvent(new CustomEvent("nova:story-created"))
          }
        />
      )}
    </>
  );
};

/* ── Unified Nav button helper ───────────────────── */
const NavBtn = ({ to, active, icon, label, onClick }) => {
  return (
    <div className="h-full flex items-center justify-center">
      <Link
        to={to}
        onClick={onClick}
        aria-label={label}
        title={label}
        className={`
          relative w-full h-full flex flex-col items-center justify-center gap-[3px] pb-[4px]
          transition-all duration-200 active:scale-90
          outline-none focus:outline-none focus-visible:outline-none focus-visible:!shadow-none [-webkit-tap-highlight-color:transparent] cursor-pointer
          ${active ? "text-[var(--primary)]" : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"}
        `}
      >
        <div className="flex items-center justify-center">{icon}</div>
        <span className="text-[10px] font-semibold tracking-[-0.01em] leading-none">
          {label}
        </span>
        {active && (
          <span
            aria-hidden="true"
            className="absolute bottom-[3px] w-5 h-[3px] rounded-full bg-[var(--primary)] shadow-[0_0_10px_var(--primary)]"
          />
        )}
      </Link>
    </div>
  );
};

export default MobileBottomNav;
