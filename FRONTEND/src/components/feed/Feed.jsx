import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import StoriesBar from "@/components/feed/StoriesBar";
import Posts from "@/components/feed/Posts";
import Post from "@/components/feed/Post";
import MobileSuggested from "@/components/users/MobileSuggested";
import { ErrorState } from "@/components/common/RequestState";
import { fetchExploreCached, getExploreCacheSnapshot } from "@/lib/exploreCache";
import { getDisplayName } from "@/lib/utils";
import { apiUrl } from "@/lib/api";
import { markNotificationsRead } from "@/redux/rtnSlice";
import { ArrowDown, ArrowUpRight, Bell, Compass, Loader2, MessageCircle, Search, Zap } from "lucide-react";
import { playCommentSound } from "@/lib/sound";

/* time-based greeting */
const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Good night";
};

/* "Wednesday · 9 October" style date */
const getDateLine = () =>
  new Date().toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

const PULL_THRESHOLD = 65;

const rankDiscoverPosts = (items = [], myId = "", followingSet = null) => {
  const now = Date.now();
  const getScore = (post) => {
    const likes = post?.likes?.length || 0;
    const comments = post?.comments?.length || 0;
    const reposts = post?.reposts?.length || 0;
    const engagement = likes + comments * 2 + reposts * 2 + 1;
    const createdMs = new Date(post?.createdAt || now).getTime();
    const hoursOld = Math.max(0, (now - createdMs) / 3600000);
    return engagement / Math.pow(hoursOld + 2, 0.8);
  };

  const isKnownAuthor = (post) => {
    const authorId = (post?.author?._id || post?.author)?.toString();
    if (!authorId) return false;
    if (myId && authorId === myId) return true;
    return Boolean(followingSet && followingSet.has(authorId));
  };

  return [...items].sort((a, b) => {
    // Prioritize new creators (non-followed) while keeping followed/self below so Discover never goes empty
    const knownA = isKnownAuthor(a) ? 1 : 0;
    const knownB = isKnownAuthor(b) ? 1 : 0;
    if (knownA !== knownB) return knownA - knownB;
    return getScore(b) - getScore(a);
  });
};

const DiscoverSkeleton = () => (
  <div className="rounded-3xl bg-[var(--surface)]/60 backdrop-blur-xl border border-[var(--border)]/60 overflow-hidden">
    <div className="flex items-center gap-3 p-4">
      <div className="size-10 rounded-full skeleton" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-28 rounded-full skeleton" />
        <div className="h-2.5 w-20 rounded-full skeleton" />
      </div>
    </div>
    <div className="aspect-[4/5] w-full skeleton" />
    <div className="p-4 space-y-3">
      <div className="h-3 w-24 rounded-full skeleton" />
      <div className="h-3 w-3/4 rounded-full skeleton" />
    </div>
  </div>
);

/* Memoized greeting header for an instant first paint */
const FeedGreeting = React.memo(({ user }) => {
  const firstName = getDisplayName(user, "there").split(" ")[0];
  const greetingPrefix = `${getGreeting()}, `;

  return (
    <header className="mb-3.5 mt-2 px-1 select-none">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--muted-foreground)]/70 animate-in fade-in duration-500">
        {getDateLine()}
      </p>
      <h1 className="mt-0.5 font-display text-[19px] sm:text-[22px] font-bold tracking-tight text-[var(--foreground)] leading-snug flex items-center flex-wrap">
        <span>{greetingPrefix}</span>
        <span className="text-grad ml-1">{firstName}</span>
      </h1>
    </header>
  );
});
FeedGreeting.displayName = "FeedGreeting";

const Feed = ({ requestState }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const { likeNotification, unreadCount } = useSelector(
    (s) => s.realTimeNotification
  );
  const unreadMessageCount = useMemo(
    () => (likeNotification || []).filter((n) => n?.type === "message" && !n?.read).length,
    [likeNotification]
  );

  const handleOpenNotifications = useCallback(() => {
    if (unreadCount > 0) {
      dispatch(markNotificationsRead());
      axios
        .patch(apiUrl("/api/v1/user/notifications/read"), {}, { withCredentials: true })
        .catch(() => undefined);
    }
    navigate("/notifications");
  }, [dispatch, navigate, unreadCount]);

  const [activeTab, setActiveTab] = useState("feed");
  const initialSnapshot = getExploreCacheSnapshot();
  const [discoverPosts, setDiscoverPosts] = useState(
    () => initialSnapshot?.posts || []
  );
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState("");
  const discoverLoadedRef = useRef(Boolean(initialSnapshot?.posts?.length));

  const loadDiscover = useCallback(async ({ force = false } = {}) => {
    setDiscoverLoading(true);
    setDiscoverError("");
    try {
      const data = await fetchExploreCached({ force });
      setDiscoverPosts(data.posts || []);
      discoverLoadedRef.current = true;
    } catch (err) {
      setDiscoverError(
        err?.response?.data?.message || err?.message || "Could not load Discover posts."
      );
    } finally {
      setDiscoverLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "discover" && !discoverLoadedRef.current) {
      loadDiscover();
    }
  }, [activeTab, loadDiscover]);

  const rankedDiscoverPosts = useMemo(() => {
    const myId = user?._id?.toString() || "";
    const followingSet = new Set(
      (user?.following || [])
        .map((id) => (id?._id || id)?.toString())
        .filter(Boolean)
    );
    return rankDiscoverPosts(discoverPosts, myId, followingSet);
  }, [discoverPosts, user?._id, user?.following]);

  const [pullY, setPullY] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const startYRef = useRef(0);
  const isPullingRef = useRef(false);
  const rafRef = useRef(null);
  const containerRef = useRef(null);

  const handleTouchStart = (e) => {
    if (window.scrollY > 4 || isRefreshing) return;
    startYRef.current = e.touches[0].clientY;
    isPullingRef.current = true;
  };

  const handleTouchMove = (e) => {
    if (!isPullingRef.current || isRefreshing || window.scrollY > 4) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - startYRef.current;
    if (diff > 10) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const distance = Math.min((diff - 10) * 0.42, 90);
        setPullY(distance);
      });
    } else if (diff < 0) {
      isPullingRef.current = false;
      if (pullY !== 0) setPullY(0);
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleTouchEnd = async () => {
    if (!isPullingRef.current) return;
    isPullingRef.current = false;

    if (pullY >= PULL_THRESHOLD && !isRefreshing) {
      setIsRefreshing(true);
      setPullY(54); // Hold spinner in view while refreshing
      playCommentSound();
      try {
        if (activeTab === "discover") {
          await loadDiscover({ force: true });
        } else if (requestState?.retry) {
          await requestState.retry();
        }
      } finally {
        setTimeout(() => {
          setIsRefreshing(false);
          setPullY(0);
        }, 600);
      }
    } else {
      setPullY(0);
    }
  };

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="max-w-[640px] mx-auto px-3 sm:px-4 py-4 sm:py-6 animate-fade-in relative"
    >
      {/* ── Bouncy Pull-To-Refresh Indicator ── */}
      <div
        className="pointer-events-none flex items-center justify-center transition-transform"
        style={{
          height: `${pullY}px`,
          transform: `translateY(${Math.max(0, pullY - 10)}px)`,
          transition: isPullingRef.current ? "none" : "all 0.35s cubic-bezier(0.18, 0.85, 0.25, 1)",
          opacity: pullY > 10 ? 1 : 0,
        }}
        aria-hidden
      >
        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--surface-2)]/90 backdrop-blur-xl border border-[var(--border)]/70 shadow-lg text-[var(--foreground)] text-[12px] font-medium">
          {isRefreshing ? (
            <>
              <Loader2 className="size-3.5 animate-spin text-[var(--primary)]" />
              <span>Updating feed…</span>
            </>
          ) : (
            <>
              <ArrowDown
                className="size-3.5 text-[var(--primary)] transition-transform duration-200"
                style={{
                  transform: `rotate(${pullY >= PULL_THRESHOLD ? 180 : 0}deg)`,
                }}
              />
              <span>{pullY >= PULL_THRESHOLD ? "Release to refresh" : "Pull to refresh"}</span>
            </>
          )}
        </div>
      </div>

      {/* ── Mobile Top Brand Header ── */}
      <div className="md:hidden flex items-center justify-between pb-3.5 pt-0.5 px-1">
        <Link to="/" className="flex items-center gap-2.5 outline-none group">
          <span className="nvs2-logo-orb size-8 shrink-0">
            <span className="nvs2-logo-halo" aria-hidden="true" />
            <img src="/logo.gif" alt="Nova" className="nvs2-logo-img size-7 object-contain" />
          </span>
          <span className="text-grad font-display text-[22px] font-semibold tracking-[-.02em] leading-none">
            Nova
          </span>
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(new CustomEvent("nova:open-command-palette"))
            }
            className="flex items-center gap-1 h-9 px-2.5 rounded-full bg-[var(--surface)]/85 hover:bg-[var(--surface-2)]/95 backdrop-blur-xl border border-[var(--border)]/75 hover:border-[var(--primary)]/40 text-[var(--muted-foreground)] hover:text-[var(--foreground)] active:scale-[0.95] transition-all shadow-[0_6px_18px_-10px_var(--glow)] outline-none focus-visible:!shadow-none cursor-pointer"
            aria-label="Quick jump to pages, people, or settings"
            title="Quick jump"
          >
            <ArrowUpRight className="size-3.5 text-[var(--primary)] shrink-0" strokeWidth={2.4} />
            <span className="text-[11.5px] font-semibold tracking-[-0.01em] whitespace-nowrap">
              Jump
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenNotifications}
            className="relative size-9 rounded-full flex items-center justify-center bg-[var(--surface)]/85 hover:bg-[var(--surface-2)]/95 backdrop-blur-xl border border-[var(--border)]/75 hover:border-[var(--primary)]/40 text-[var(--foreground)] active:scale-[0.94] transition-all shadow-[0_6px_18px_-10px_var(--glow)] outline-none focus-visible:!shadow-none cursor-pointer"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
            title="Notifications"
          >
            <Bell className="size-[17px]" strokeWidth={2.1} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9.5px] font-bold bg-rose-500 text-white border-2 border-[var(--background)] shadow-sm tabular-nums">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          <Link
            to="/chat"
            className="relative size-9 rounded-full flex items-center justify-center bg-[var(--surface)]/85 hover:bg-[var(--surface-2)]/95 backdrop-blur-xl border border-[var(--border)]/75 hover:border-[var(--primary)]/40 text-[var(--foreground)] active:scale-[0.94] transition-all shadow-[0_6px_18px_-10px_var(--glow)] outline-none focus-visible:!shadow-none cursor-pointer"
            aria-label={unreadMessageCount > 0 ? `Messages (${unreadMessageCount} unread)` : "Messages"}
            title="Messages"
          >
            <MessageCircle className="size-[17px]" strokeWidth={2.1} />
            {unreadMessageCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9.5px] font-bold bg-rose-500 text-white border-2 border-[var(--background)] shadow-sm tabular-nums">
                {unreadMessageCount > 9 ? "9+" : unreadMessageCount}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* ── Feed | Discover Top Bar (+ desktop Search pill) ── */}
      <div className="flex items-center justify-between gap-3 mb-3 px-0.5 border-b border-[var(--border)]/50">
        <div
          className="flex items-center gap-5"
          role="tablist"
          aria-label="Home feed views"
        >
          {[
            { id: "feed", label: "Feed" },
            { id: "discover", label: "Discover" },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`relative pb-2.5 pt-1 text-[14.5px] font-semibold tracking-[-0.01em] transition-colors duration-200 outline-none focus-visible:!shadow-none cursor-pointer ${
                  isActive
                    ? "text-[var(--foreground)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]/85"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-px h-[2.5px] rounded-full transition-all duration-250 ease-[cubic-bezier(.2,.8,.2,1)] ${
                    isActive
                      ? "bg-[var(--primary)] opacity-100 scale-x-100"
                      : "bg-[var(--primary)] opacity-0 scale-x-50"
                  }`}
                />
              </button>
            );
          })}

          <Link
            to="/pulse"
            className="relative pb-2.5 pt-1 inline-flex items-center gap-1 text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--muted-foreground)] hover:text-[var(--primary)] transition-colors duration-200 outline-none focus-visible:!shadow-none"
          >
            <Zap className="size-3.5 text-[var(--primary)]" strokeWidth={2.4} />
            <span>Pulse</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(new CustomEvent("nova:open-command-palette"))
          }
          className="hidden md:flex items-center gap-2 mb-1.5 h-8 px-3 rounded-full bg-[var(--surface)]/70 hover:bg-[var(--surface-2)]/90 border border-[var(--border)]/65 hover:border-[var(--primary)]/35 text-[12px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-all duration-200 outline-none focus-visible:!shadow-none cursor-pointer shrink-0"
          aria-label="Quick search (Ctrl+K)"
        >
          <Search className="size-3.5 shrink-0 opacity-80" strokeWidth={2} />
          <span className="hidden sm:inline">Search</span>
          <kbd className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-[var(--surface-2)]/80 border border-[var(--border)]/60 text-[var(--muted-foreground)] leading-none">
            Ctrl K
          </kbd>
        </button>
      </div>

      {activeTab === "feed" ? (
        <>
          <StoriesBar />

          {/* ── Compact Animated Typewriter Greeting ── */}
          <FeedGreeting user={user} />

          <Posts
            requestState={requestState}
            onSwitchToDiscover={() => setActiveTab("discover")}
          />
        </>
      ) : (
        <div className="space-y-4 pt-1">
          {discoverLoading && rankedDiscoverPosts.length === 0 ? (
            <>
              <DiscoverSkeleton />
              <DiscoverSkeleton />
            </>
          ) : discoverError && rankedDiscoverPosts.length === 0 ? (
            <ErrorState
              message={discoverError}
              onRetry={() => loadDiscover({ force: true })}
            />
          ) : rankedDiscoverPosts.length === 0 ? (
            <div className="rounded-3xl bg-[var(--surface)]/60 backdrop-blur-xl border border-[var(--border)]/60 p-12 text-center">
              <div className="mx-auto size-14 rounded-2xl bg-[var(--surface-2)] flex items-center justify-center mb-4">
                <Compass
                  className="size-6 text-[var(--muted-foreground)]"
                  strokeWidth={1.8}
                />
              </div>
              <p className="font-display text-lg font-semibold text-[var(--foreground)]">
                Nothing to discover yet
              </p>
              <p className="mt-1.5 text-sm text-[var(--muted-foreground)] max-w-xs mx-auto">
                Check back soon for fresh posts and trending topics from Nova.
              </p>
            </div>
          ) : (
            <>
              {rankedDiscoverPosts.map((post, index) => (
                <div
                  key={post._id}
                  className="feed-post-card animate-slide-up opacity-0"
                  style={{
                    animationDelay: `${Math.min(index * 45, 400)}ms`,
                    animationFillMode: "forwards",
                  }}
                >
                  <Post post={post} priority={index === 0} />
                </div>
              ))}

              <div className="flex justify-center pt-2 pb-1">
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--surface)]/75 hover:bg-[var(--surface-2)] border border-[var(--border)]/65 hover:border-[var(--primary)]/35 text-[12.5px] font-medium text-[var(--foreground)] transition-all duration-200"
                >
                  <Compass className="size-3.5 text-[var(--primary)]" />
                  <span>Open full Explore</span>
                </Link>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Suggested Users (Mobile/Tablet — placed neatly under posts) ── */}
      <div className="lg:hidden mt-8 mb-4">
        <MobileSuggested />
      </div>
    </div>
  );
};

export default Feed;
