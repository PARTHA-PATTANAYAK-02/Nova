import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import {
  ArrowLeft,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Film,
  Heart,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  Send,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import RichText from "@/components/common/RichText";
import CommentDialog from "@/components/comments/CommentDialog";
import ShareDialog from "@/components/feed/ShareDialog";
import { fetchExploreCached } from "@/lib/exploreCache";
import { apiUrl } from "@/lib/api";
import { fmtCount, formatCompactTimeAgo, getDisplayName, getErrorMessage } from "@/lib/utils";
import { playLikeSound } from "@/lib/sound";
import { setSelectedPost, updatePost } from "@/redux/postSlice";
import { updateBookmarks, updateFollowing } from "@/redux/authSlice";

const VIDEO_EXT_RE = /\.(mp4|mov|webm|mkv|m4v)(\?|#|$)/i;

function isVideoMediaItem(item) {
  if (!item) return false;
  if (typeof item === "string") return VIDEO_EXT_RE.test(item);
  if (item.mediaType === "video" || item.type === "video") return true;
  if (item.mediaType === "image" || item.type === "image") return false;
  return VIDEO_EXT_RE.test(item.url || "");
}

/**
 * Cloudinary Free bandwidth saver: serves ~60-70% lighter 720p eco stream
 * without touching stored originals. Falls back automatically if a URL errors.
 */
function toEcoVideoUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.includes("res.cloudinary.com")) {
    return rawUrl;
  }
  const marker = "/video/upload/";
  const idx = rawUrl.indexOf(marker);
  if (idx === -1) return rawUrl;
  const after = rawUrl.slice(idx + marker.length);
  // Skip if already transformed
  if (/^(f_|q_|w_|c_|vc_)/.test(after)) return rawUrl;
  return `${rawUrl.slice(0, idx + marker.length)}f_auto,q_auto:eco,w_720/${after}`;
}

function extractReelsFromPosts(posts = []) {
  const reels = [];
  for (const post of posts) {
    if (!post?._id) continue;
    const mediaList =
      Array.isArray(post.media) && post.media.length > 0
        ? post.media
        : post.image
          ? [{ url: post.image, mediaType: post.mediaType || "image" }]
          : [];

    const firstVideo = mediaList.find(isVideoMediaItem);
    if (!firstVideo) continue;

    const rawUrl = typeof firstVideo === "string" ? firstVideo : firstVideo.url;
    if (!rawUrl) continue;

    reels.push({
      id: `${post._id}`,
      post,
      rawUrl,
      ecoUrl: toEcoVideoUrl(rawUrl),
    });
  }
  return reels;
}

const ReelSlide = ({
  reel,
  isActive,
  muted,
  onToggleMute,
  onOpenComments,
  onOpenShare,
}) => {
  const { post } = reel;
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);

  const videoRef = useRef(null);
  const lastTapRef = useRef(0);
  const burstTimerRef = useRef(null);
  const flashTimerRef = useRef(null);

  const [useFallbackUrl, setUseFallbackUrl] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [tapFlash, setTapFlash] = useState(null); // "play" | "pause" | null
  const [likeBusy, setLikeBusy] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);

  const author = post.author || {};
  const authorId = (author._id || author)?.toString();
  const myId = user?._id?.toString();
  const isSelf = Boolean(authorId && myId && authorId === myId);

  const [liked, setLiked] = useState(() =>
    (post.likes || []).some((id) => (id?._id || id)?.toString() === myId)
  );
  const [likeCount, setLikeCount] = useState(() => post.likes?.length || 0);

  const isFollowing = useMemo(
    () =>
      (user?.following || []).some(
        (id) => (id?._id || id)?.toString() === authorId
      ),
    [user?.following, authorId]
  );

  const isBookmarked = useMemo(
    () =>
      (user?.bookmarks || []).some(
        (id) => (id?._id || id)?.toString() === post._id?.toString()
      ),
    [user?.bookmarks, post._id]
  );

  const srcUrl = useFallbackUrl ? reel.rawUrl : reel.ecoUrl;

  // Strictly play ONLY the active visible reel; pause every off-screen video immediately
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (isActive) {
      v.muted = muted;
      const playPromise = v.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          setPlaying(false);
        });
      }
    } else {
      v.pause();
      setPlaying(false);
    }
  }, [isActive, muted, srcUrl]);

  // Pause when browser tab goes hidden
  useEffect(() => {
    const onVisibility = () => {
      const v = videoRef.current;
      if (!v) return;
      if (document.hidden) {
        v.pause();
      } else if (isActive) {
        v.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isActive]);

  useEffect(() => {
    return () => {
      window.clearTimeout(burstTimerRef.current);
      window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const flashIcon = (state) => {
    setTapFlash(state);
    window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setTapFlash(null), 550);
  };

  const handleLike = useCallback(async () => {
    if (!user?._id || likeBusy) return;
    const prevLiked = liked;
    const nextLiked = !prevLiked;
    const nextCount = Math.max(0, likeCount + (nextLiked ? 1 : -1));
    setLiked(nextLiked);
    setLikeCount(nextCount);
    if (nextLiked) playLikeSound();
    setLikeBusy(true);

    try {
      const endpoint = nextLiked ? "like" : "dislike";
      const res = await axios.get(apiUrl(`/api/v1/post/${post._id}/${endpoint}`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        const nextLikes = nextLiked
          ? [...new Set([...(post.likes || []).map((id) => (id?._id || id)?.toString()), myId])]
          : (post.likes || []).filter((id) => (id?._id || id)?.toString() !== myId);
        dispatch(updatePost({ ...post, likes: nextLikes }));
      }
    } catch (err) {
      setLiked(prevLiked);
      setLikeCount(likeCount);
      toast.error(getErrorMessage(err, "Could not update like."));
    } finally {
      setLikeBusy(false);
    }
  }, [user?._id, likeBusy, liked, likeCount, post, myId, dispatch]);

  const handleDoubleTap = () => {
    setHeartBurst(true);
    window.clearTimeout(burstTimerRef.current);
    burstTimerRef.current = window.setTimeout(() => setHeartBurst(false), 850);
    if (!liked) handleLike();
  };

  const handleVideoTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      lastTapRef.current = 0;
      handleDoubleTap();
      return;
    }
    lastTapRef.current = now;

    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      flashIcon("play");
    } else {
      v.pause();
      flashIcon("pause");
    }
  };

  const handleFollow = async () => {
    if (!authorId || isSelf || followBusy) return;
    setFollowBusy(true);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/user/followorunfollow/${authorId}`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        dispatch(updateFollowing(authorId));
        toast.success(res.data.message);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to update follow."));
    } finally {
      setFollowBusy(false);
    }
  };

  const handleBookmark = async () => {
    if (bookmarkBusy) return;
    setBookmarkBusy(true);
    try {
      const res = await axios.get(apiUrl(`/api/v1/post/${post._id}/bookmark`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        dispatch(updateBookmarks(post._id));
        toast.success(res.data.message);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to save post."));
    } finally {
      setBookmarkBusy(false);
    }
  };

  const handleSeek = (e) => {
    const v = videoRef.current;
    if (!v || !duration) return;
    const val = Number(e.target.value);
    v.currentTime = val;
    setProgress(val);
  };

  const pct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;

  return (
    <div className="h-full w-full snap-start snap-always flex items-center justify-center md:py-3">
      <div className="relative w-full h-full md:w-auto md:aspect-[9/16] md:max-w-[calc(100%-24px)] md:max-h-full bg-black md:rounded-3xl md:border md:border-white/10 md:shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85)] overflow-hidden select-none">
        {/* Video element */}
        <video
          ref={videoRef}
          src={srcUrl}
          playsInline
          loop
          muted={muted}
          preload={isActive ? "auto" : "metadata"}
          onError={() => {
            if (!useFallbackUrl && reel.ecoUrl !== reel.rawUrl) {
              setUseFallbackUrl(true);
            }
          }}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (d && Number.isFinite(d)) setDuration(d);
          }}
          onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime || 0)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onClick={handleVideoTap}
          className="size-full object-contain bg-black cursor-pointer"
        />

        {/* Soft bottom gradient for crisp text contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/85 via-black/40 to-transparent"
        />

        {/* Subtle play/pause tap flash */}
        {tapFlash && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="size-16 rounded-full bg-black/50 backdrop-blur-md border border-white/20 flex items-center justify-center text-white animate-in zoom-in-75 fade-in duration-150">
              {tapFlash === "play" ? (
                <Play className="size-7 fill-white ml-0.5" />
              ) : (
                <Pause className="size-7 fill-white" />
              )}
            </div>
          </div>
        )}

        {/* Double-tap heart burst */}
        {heartBurst && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
            <Heart
              className="size-24 text-rose-500 fill-rose-500 drop-shadow-[0_10px_28px_rgba(244,63,94,0.65)] animate-in zoom-in-50 duration-200"
              strokeWidth={1.5}
            />
          </div>
        )}

        {/* Right vertical action rail */}
        <div className="absolute right-3 bottom-16 md:bottom-12 z-20 flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={handleLike}
            className="flex flex-col items-center gap-1 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label={liked ? "Unlike reel" : "Like reel"}
          >
            <span className="size-11 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <Heart
                className={`size-5.5 transition-colors ${
                  liked ? "text-rose-500 fill-rose-500" : "text-white"
                }`}
                strokeWidth={2}
              />
            </span>
            <span className="text-[11px] font-semibold drop-shadow">
              {fmtCount(likeCount)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(post)}
            className="flex flex-col items-center gap-1 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label="Comments"
          >
            <span className="size-11 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <MessageCircle className="size-5.5" strokeWidth={2} />
            </span>
            <span className="text-[11px] font-semibold drop-shadow">
              {fmtCount(post.comments?.length || 0)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenShare(post)}
            className="flex flex-col items-center gap-1 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label="Share reel"
          >
            <span className="size-11 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <Send className="size-5" strokeWidth={2} />
            </span>
          </button>

          <button
            type="button"
            onClick={handleBookmark}
            disabled={bookmarkBusy}
            className="flex flex-col items-center gap-1 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label={isBookmarked ? "Unsave reel" : "Save reel"}
          >
            <span className="size-11 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <Bookmark
                className={`size-5 ${
                  isBookmarked ? "text-amber-400 fill-amber-400" : "text-white"
                }`}
                strokeWidth={2}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="size-10 rounded-full bg-black/45 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer"
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeX className="size-4.5" /> : <Volume2 className="size-4.5" />}
          </button>
        </div>

        {/* Bottom-left author & caption */}
        <div className="absolute left-3.5 right-18 bottom-6 md:bottom-5 z-20 space-y-2 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate(`/profile/${author.username || author._id}`)}
              className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
            >
              <Avatar className="size-9 border border-white/25 shrink-0">
                <AvatarImage src={author.profilePicture} />
                <AvatarFallback className="text-xs font-semibold bg-white/15 text-white">
                  {getDisplayName(author, "U").charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold truncate drop-shadow">
                  {getDisplayName(author, "Creator")}
                </p>
                {(author.username || post?.createdAt) && (
                  <p className="flex items-center gap-1 text-[11px] text-white/75 truncate leading-tight">
                    {author.username && <span className="truncate">@{author.username}</span>}
                    {author.username && post?.createdAt && <span aria-hidden="true" className="opacity-60">·</span>}
                    {post?.createdAt && (
                      <time dateTime={post.createdAt} className="shrink-0 tabular-nums">
                        {formatCompactTimeAgo(post.createdAt)}
                      </time>
                    )}
                  </p>
                )}
              </div>
            </button>

            {!isSelf && authorId && (
              <button
                type="button"
                onClick={handleFollow}
                disabled={followBusy}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-all active:scale-95 cursor-pointer shrink-0 ${
                  isFollowing
                    ? "bg-white/15 border-white/30 text-white"
                    : "bg-white text-black border-white hover:opacity-90"
                }`}
              >
                {isFollowing ? "Following" : "Follow"}
              </button>
            )}
          </div>

          {post.caption && (
            <div
              onClick={() => setCaptionExpanded((v) => !v)}
              className={`text-[12.5px] leading-snug text-white/92 drop-shadow cursor-pointer ${
                captionExpanded ? "max-h-32 overflow-y-auto pr-1" : "line-clamp-2"
              }`}
            >
              <RichText text={post.caption} />
            </div>
          )}
        </div>

        {/* Sleek bottom seek bar */}
        <div className="absolute inset-x-0 bottom-0 z-30 h-1.5 hover:h-2 bg-white/20 transition-all">
          <div
            className="h-full bg-[var(--primary)] transition-[width] duration-100"
            style={{ width: `${pct}%` }}
          />
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.05}
            value={Math.min(progress, duration || 0)}
            onChange={handleSeek}
            aria-label="Seek video"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        {/* Subtle paused center indicator */}
        {!playing && !tapFlash && isActive && duration > 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="size-14 rounded-full bg-black/40 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white/90">
              <Play className="size-6 fill-white ml-0.5" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const ReelsPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const containerRef = useRef(null);
  const slideRefs = useRef([]);

  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem("nova_video_muted") !== "false";
    } catch {
      return true;
    }
  });

  const [commentOpen, setCommentOpen] = useState(false);
  const [sharePost, setSharePost] = useState(null);

  const loadReels = useCallback(async (force = false) => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchExploreCached({ force });
      setReels(extractReelsFromPosts(data.posts || []));
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not load Reels.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReels(false);
  }, [loadReels]);

  // Track which reel is currently in view (strictly 1 active playing video at a time)
  useEffect(() => {
    if (reels.length === 0) return undefined;
    const rootEl = containerRef.current;
    if (!rootEl) return undefined;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = Number(entry.target.dataset.reelIndex);
            if (Number.isFinite(idx)) setActiveIndex(idx);
          }
        }
      },
      { root: rootEl, threshold: [0.6] }
    );

    slideRefs.current.forEach((el) => {
      if (el) io.observe(el);
    });

    return () => io.disconnect();
  }, [reels.length]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("nova_video_muted", next ? "true" : "false");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const scrollToIndex = useCallback(
    (nextIdx) => {
      const clamped = Math.max(0, Math.min(reels.length - 1, nextIdx));
      const el = slideRefs.current[clamped];
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [reels.length]
  );

  // Desktop keyboard navigation
  useEffect(() => {
    const onKeyDown = (e) => {
      if (commentOpen || sharePost) return;
      if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA") return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key.toLowerCase() === "m") {
        toggleMute();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, commentOpen, sharePost, scrollToIndex, toggleMute]);

  const handleOpenComments = useCallback(
    (post) => {
      dispatch(setSelectedPost(post));
      setCommentOpen(true);
    },
    [dispatch]
  );

  if (loading) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-3 bg-black/95 text-white">
        <Loader2 className="size-7 animate-spin text-[var(--primary)]" />
        <p className="text-xs font-medium text-white/70">Loading Reels…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-3 px-6 text-center bg-[var(--background)]">
        <Film className="size-10 text-[var(--muted-foreground)]" />
        <p className="text-sm font-semibold text-[var(--foreground)]">{error}</p>
        <button
          type="button"
          onClick={() => loadReels(true)}
          className="px-4 py-2 rounded-full bg-grad-btn text-white text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (reels.length === 0) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-3 px-6 text-center bg-[var(--background)]">
        <div className="size-16 rounded-3xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
          <Film className="size-7" />
        </div>
        <h1 className="font-display text-lg font-bold text-[var(--foreground)]">
          No Reels yet
        </h1>
        <p className="text-xs text-[var(--muted-foreground)] max-w-xs">
          Upload a video post to kick off the Reels feed on Nova!
        </p>
        <button
          type="button"
          onClick={() => navigate("/")}
          className="mt-1 px-4 py-2 rounded-full bg-grad-btn text-white text-xs font-semibold cursor-pointer"
        >
          Back to Feed
        </button>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-black overflow-hidden max-md:pb-[calc(4.1rem+env(safe-area-inset-bottom,0px))]">
      {/* Floating top header */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/65 to-transparent">
        <div className="flex items-center gap-2.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="md:hidden size-9 rounded-full bg-black/45 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 cursor-pointer"
            aria-label="Go back"
          >
            <ArrowLeft className="size-4.5" />
          </button>
          <div className="flex items-center gap-1.5 text-white drop-shadow">
            <Film className="size-4.5 text-[var(--primary)]" />
            <h1 className="font-display text-[17px] font-bold tracking-tight">
              Reels
            </h1>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white/90 tabular-nums">
          {activeIndex + 1} / {reels.length}
        </span>
      </div>

      {/* Desktop floating up/down navigation chevrons */}
      {reels.length > 1 && (
        <div className="hidden md:flex flex-col gap-2 fixed right-6 top-1/2 -translate-y-1/2 z-30">
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Previous reel"
            className="size-10 rounded-full bg-[var(--surface)]/80 hover:bg-[var(--surface-2)] backdrop-blur-md border border-[var(--border)] flex items-center justify-center text-[var(--foreground)] disabled:opacity-35 cursor-pointer transition-all"
          >
            <ChevronUp className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex === reels.length - 1}
            aria-label="Next reel"
            className="size-10 rounded-full bg-[var(--surface)]/80 hover:bg-[var(--surface-2)] backdrop-blur-md border border-[var(--border)] flex items-center justify-center text-[var(--foreground)] disabled:opacity-35 cursor-pointer transition-all"
          >
            <ChevronDown className="size-5" />
          </button>
        </div>
      )}

      {/* Vertical scroll-snap Reels feed */}
      <div
        ref={containerRef}
        className="h-full w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar scroll-smooth"
      >
        {reels.map((reel, idx) => (
          <div
            key={reel.id}
            data-reel-index={idx}
            ref={(el) => {
              slideRefs.current[idx] = el;
            }}
            className="h-full w-full snap-start snap-always"
          >
            <ReelSlide
              reel={reel}
              isActive={idx === activeIndex && !commentOpen && !sharePost}
              muted={muted}
              onToggleMute={toggleMute}
              onOpenComments={handleOpenComments}
              onOpenShare={setSharePost}
            />
          </div>
        ))}
      </div>

      {/* Shared Comment & Share dialogs */}
      <CommentDialog open={commentOpen} setOpen={setCommentOpen} />
      <ShareDialog
        open={Boolean(sharePost)}
        onOpenChange={(v) => !v && setSharePost(null)}
        post={sharePost}
      />
    </div>
  );
};

export default ReelsPage;
