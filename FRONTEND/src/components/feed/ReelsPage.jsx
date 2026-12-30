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

function toAmbientPosterUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.includes("res.cloudinary.com")) {
    return "";
  }
  const marker = "/video/upload/";
  const idx = rawUrl.indexOf(marker);
  if (idx === -1) return "";
  const after = rawUrl.slice(idx + marker.length).split("?")[0];
  const jpgPath = VIDEO_EXT_RE.test(after)
    ? after.replace(VIDEO_EXT_RE, ".jpg")
    : `${after}.jpg`;
  return `${rawUrl.slice(0, idx + marker.length)}so_auto,w_120,q_50,f_jpg/${jpgPath}`;
}

function formatSeekTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = String(Math.floor(seconds % 60)).padStart(2, "0");
  return `${m}:${s}`;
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
      posterUrl: toAmbientPosterUrl(rawUrl),
    });
  }
  return reels;
}

const LAST_REEL_ID_KEY = "nova_last_reel_id";
const LAST_REEL_INDEX_KEY = "nova_last_reel_index";
const SEEN_REELS_KEY = "nova_seen_reels";
const REELS_SEED_KEY = "nova_reels_order_seed";
const MAX_SEEN_REELS = 200;
const lastReelTimeMap = new Map();

function readSeenReelIds() {
  try {
    const raw = localStorage.getItem(SEEN_REELS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function markReelSeen(id) {
  if (!id) return;
  try {
    const raw = localStorage.getItem(SEEN_REELS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(parsed) ? parsed.map(String) : [];
    const key = String(id);
    if (list[list.length - 1] === key) return;
    const filtered = list.filter((x) => x !== key);
    filtered.push(key);
    const trimmed = filtered.slice(-MAX_SEEN_REELS);
    localStorage.setItem(SEEN_REELS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

function getSessionOrderSeed() {
  try {
    const existing = sessionStorage.getItem(REELS_SEED_KEY);
    if (existing) return existing;
    const seed = String(Math.floor(Math.random() * 1e9));
    sessionStorage.setItem(REELS_SEED_KEY, seed);
    return seed;
  } catch {
    return "nova-default";
  }
}

function seededUnitHash(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10000) / 10000;
}

/**
 * Instagram-lite client ranking (100% free, zero extra API calls):
 * - Unseen reels come first (cycles cleanly once all reels are seen)
 * - Boosts engagement (log-scaled likes + comments), freshness & followed creators
 * - Places current user's own videos later for better discovery
 * - Stable seeded jitter per session so fresh sessions feel varied without mid-session jumps
 */
function rankReels(reels, currentUser, seenSet, seed) {
  if (!Array.isArray(reels) || reels.length <= 1) return reels;

  const myId = currentUser?._id?.toString() || "";
  const followingIds = new Set(
    (currentUser?.following || []).map((id) => (id?._id || id)?.toString()).filter(Boolean)
  );
  const hasUnseen = reels.some((r) => !seenSet.has(r.id));
  const nowMs = Date.now();

  return reels
    .map((reel) => {
      const post = reel.post || {};
      const authorId = (post.author?._id || post.author)?.toString() || "";
      const likes = post.likes?.length || 0;
      const comments = post.comments?.length || 0;
      const createdMs = new Date(post.createdAt || 0).getTime();
      const ageDays = createdMs > 0 ? Math.max(0, (nowMs - createdMs) / 86400000) : 30;

      const engagementScore = Math.log1p(likes * 1.5 + comments * 2.5) * 3;
      const freshnessScore = Math.max(0, 4 - ageDays * 0.25);
      const followingBoost = followingIds.has(authorId) ? 2 : 0;
      const ownPenalty = myId && authorId === myId ? -6 : 0;
      const unseenBoost = hasUnseen && !seenSet.has(reel.id) ? 10 : 0;
      const jitter = seededUnitHash(`${seed}:${reel.id}`) * 1.5;

      return {
        reel,
        score:
          unseenBoost +
          engagementScore +
          freshnessScore +
          followingBoost +
          ownPenalty +
          jitter,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.reel);
}

function readSavedReelPosition() {
  try {
    const id = sessionStorage.getItem(LAST_REEL_ID_KEY) || "";
    const rawIdx = sessionStorage.getItem(LAST_REEL_INDEX_KEY);
    const idx = rawIdx !== null ? Number(rawIdx) : -1;
    return { id, idx: Number.isFinite(idx) ? idx : -1 };
  } catch {
    return { id: "", idx: -1 };
  }
}

function saveReelPosition(id, idx) {
  try {
    if (id) sessionStorage.setItem(LAST_REEL_ID_KEY, String(id));
    if (Number.isFinite(idx) && idx >= 0) {
      sessionStorage.setItem(LAST_REEL_INDEX_KEY, String(idx));
    }
  } catch {
    // ignore storage errors
  }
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
  const scrubberRef = useRef(null);
  const isSeekingRef = useRef(false);
  const lastTapRef = useRef(0);
  const burstTimerRef = useRef(null);
  const flashTimerRef = useRef(null);

  const [useFallbackUrl, setUseFallbackUrl] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);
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

  const seekToClientX = (clientX) => {
    const bar = scrubberRef.current;
    const v = videoRef.current;
    if (!bar || !v || !duration) return;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const nextTime = ratio * duration;
    v.currentTime = nextTime;
    setProgress(nextTime);
  };

  const handleScrubStart = (e) => {
    e.stopPropagation();
    isSeekingRef.current = true;
    setIsSeeking(true);
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
    seekToClientX(e.clientX);
  };

  const handleScrubMove = (e) => {
    if (!isSeekingRef.current) return;
    e.stopPropagation();
    seekToClientX(e.clientX);
  };

  const handleScrubEnd = (e) => {
    if (!isSeekingRef.current) return;
    e.stopPropagation();
    seekToClientX(e.clientX);
    isSeekingRef.current = false;
    setIsSeeking(false);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore release errors
    }
  };

  const pct = duration > 0 ? Math.min(100, (progress / duration) * 100) : 0;

  return (
    <div className="h-full w-full snap-start snap-always flex items-center justify-center md:py-4">
      <div className="relative w-full h-full md:w-auto md:aspect-[9/16] md:max-w-[calc(100%-24px)] md:max-h-full bg-black md:rounded-3xl md:border md:border-white/15 md:shadow-[0_28px_80px_-18px_rgba(0,0,0,0.9)] overflow-hidden select-none">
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
            const v = e.currentTarget;
            const d = v.duration;
            if (d && Number.isFinite(d)) {
              setDuration(d);
              const savedTime = lastReelTimeMap.get(reel.id);
              if (
                typeof savedTime === "number" &&
                savedTime > 0.5 &&
                savedTime < d - 0.5
              ) {
                v.currentTime = savedTime;
                setProgress(savedTime);
              }
            }
          }}
          onTimeUpdate={(e) => {
            if (!isSeekingRef.current) {
              const t = e.currentTarget.currentTime || 0;
              setProgress(t);
              if (t > 0.5) lastReelTimeMap.set(reel.id, t);
            }
          }}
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

        {/* Right vertical action rail (compact on desktop, touch-sized on mobile) */}
        <div className="absolute right-3 md:right-2.5 bottom-16 md:bottom-5 z-20 flex flex-col items-center gap-4 md:gap-2.5">
          <button
            type="button"
            onClick={handleLike}
            className="flex flex-col items-center gap-1 md:gap-0.5 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label={liked ? "Unlike reel" : "Like reel"}
          >
            <span className="size-11 md:size-9 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <Heart
                className={`size-5.5 md:size-4 transition-colors ${
                  liked ? "text-rose-500 fill-rose-500" : "text-white"
                }`}
                strokeWidth={2}
              />
            </span>
            <span className="text-[11px] md:text-[10.5px] font-semibold drop-shadow leading-none tabular-nums">
              {fmtCount(likeCount) || "0"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(post)}
            className="flex flex-col items-center gap-1 md:gap-0.5 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label="Comments"
          >
            <span className="size-11 md:size-9 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <MessageCircle className="size-5.5 md:size-4" strokeWidth={2} />
            </span>
            <span className="text-[11px] md:text-[10.5px] font-semibold drop-shadow leading-none tabular-nums">
              {fmtCount(post.comments?.length || 0) || "0"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenShare(post)}
            className="flex flex-col items-center gap-1 md:gap-0.5 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label="Share reel"
          >
            <span className="size-11 md:size-9 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <Send className="size-5 md:size-4" strokeWidth={2} />
            </span>
          </button>

          <button
            type="button"
            onClick={handleBookmark}
            disabled={bookmarkBusy}
            className="flex flex-col items-center gap-1 md:gap-0.5 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label={isBookmarked ? "Unsave reel" : "Save reel"}
          >
            <span className="size-11 md:size-9 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <Bookmark
                className={`size-5 md:size-4 ${
                  isBookmarked ? "text-amber-400 fill-amber-400" : "text-white"
                }`}
                strokeWidth={2}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="size-10 md:size-8 rounded-full bg-black/45 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer"
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? (
              <VolumeX className="size-4.5 md:size-3.5" />
            ) : (
              <Volume2 className="size-4.5 md:size-3.5" />
            )}
          </button>
        </div>

        {/* Bottom-left author & caption */}
        <div className="absolute left-3.5 right-18 md:right-14 bottom-6 md:bottom-5 z-20 space-y-2 text-white">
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

        {/* Touch-friendly bottom seek bar (32px hit target, pointer capture for mobile drag) */}
        <div
          ref={scrubberRef}
          role="slider"
          aria-label="Seek video"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration || 0)}
          aria-valuenow={Math.round(progress || 0)}
          tabIndex={0}
          onPointerDown={handleScrubStart}
          onPointerMove={handleScrubMove}
          onPointerUp={handleScrubEnd}
          onPointerCancel={handleScrubEnd}
          onClick={(e) => e.stopPropagation()}
          className="group absolute inset-x-0 bottom-0 z-40 h-8 flex items-end cursor-pointer touch-none select-none"
        >
          {/* Floating live timestamp pill while scrubbing */}
          {isSeeking && duration > 0 && (
            <div
              className="pointer-events-none absolute bottom-7 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/80 border border-white/15 text-[10.5px] font-semibold text-white tabular-nums shadow-lg whitespace-nowrap"
              style={{ left: `${Math.min(90, Math.max(10, pct))}%` }}
            >
              {formatSeekTime(progress)} / {formatSeekTime(duration)}
            </div>
          )}

          {/* Track */}
          <div
            className={`relative w-full bg-white/25 transition-[height] duration-150 ${
              isSeeking ? "h-[5px]" : "h-[3px] group-hover:h-[5px]"
            }`}
          >
            <div
              className="h-full bg-[var(--primary)]"
              style={{ width: `${pct}%` }}
            />
            {/* Scrubber thumb dot */}
            <span
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.85)] transition-transform duration-150 ${
                isSeeking
                  ? "size-3.5 scale-100"
                  : "size-3 scale-0 group-hover:scale-100"
              }`}
              style={{ left: `${pct}%` }}
            />
          </div>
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
  const { user } = useSelector((s) => s.auth);
  const userRef = useRef(user);
  userRef.current = user;

  const containerRef = useRef(null);
  const slideRefs = useRef([]);
  const hasRestoredRef = useRef(false);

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
      const extracted = extractReelsFromPosts(data.posts || []);
      const seenSet = readSeenReelIds();
      const seed = getSessionOrderSeed();
      setReels(rankReels(extracted, userRef.current, seenSet, seed));
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || "Could not load Reels.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReels(false);
  }, [loadReels]);

  // Restore last watched reel position once reels are ready
  useEffect(() => {
    if (loading || reels.length === 0 || hasRestoredRef.current) return undefined;

    const { id: savedId, idx: savedIdx } = readSavedReelPosition();
    let targetIdx = 0;
    if (savedId) {
      const byId = reels.findIndex((r) => r.id === savedId);
      if (byId >= 0) targetIdx = byId;
      else if (savedIdx >= 0) targetIdx = Math.min(savedIdx, reels.length - 1);
    } else if (savedIdx >= 0) {
      targetIdx = Math.min(savedIdx, reels.length - 1);
    }

    setActiveIndex(targetIdx);

    const rafId = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      const el = slideRefs.current[targetIdx];
      if (container && targetIdx > 0) {
        const targetTop = el ? el.offsetTop : targetIdx * container.clientHeight;
        container.scrollTo({ top: targetTop, behavior: "auto" });
      }
      // Allow scroll observer & persistence only after the initial jump settles
      window.requestAnimationFrame(() => {
        hasRestoredRef.current = true;
      });
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [loading, reels]);

  // Persist currently viewed reel & mark as seen after staying 1.5s
  useEffect(() => {
    if (!hasRestoredRef.current || reels.length === 0) return undefined;
    const current = reels[activeIndex];
    if (!current?.id) return undefined;

    saveReelPosition(current.id, activeIndex);
    const seenTimer = window.setTimeout(() => {
      markReelSeen(current.id);
    }, 1500);

    return () => window.clearTimeout(seenTimer);
  }, [activeIndex, reels]);

  // Track which reel is currently in view (strictly 1 active playing video at a time)
  useEffect(() => {
    if (reels.length === 0) return undefined;
    const rootEl = containerRef.current;
    if (!rootEl) return undefined;

    const io = new IntersectionObserver(
      (entries) => {
        if (!hasRestoredRef.current) return;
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
      const container = containerRef.current;
      const el = slideRefs.current[clamped];
      setActiveIndex(clamped);
      if (container) {
        const targetTop = el ? el.offsetTop : clamped * container.clientHeight;
        container.scrollTo({ top: targetTop, behavior: "smooth" });
      }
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

  const activePosterUrl = reels[activeIndex]?.posterUrl || "";

  return (
    <div className="h-full w-full md:p-3 md:pl-2">
      <div className="relative h-full w-full bg-[#07070c] overflow-hidden md:rounded-3xl md:border md:border-[var(--border)]/60 md:shadow-[0_24px_64px_-32px_rgba(0,0,0,0.65)] max-md:pb-[calc(4.1rem+env(safe-area-inset-bottom,0px))]">
      {/* Cinema-style ambient glow — crossfades smoothly with the active reel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#07070c]"
      >
        {reels.map((reel, idx) => {
          const isCurrent = idx === activeIndex;
          const isNearby = Math.abs(idx - activeIndex) <= 1;
          if (!reel.posterUrl || !isNearby) return null;
          return (
            <img
              key={`ambient-${reel.id}`}
              src={reel.posterUrl}
              alt=""
              loading="eager"
              decoding="async"
              className={`absolute inset-0 size-full object-cover scale-125 blur-[68px] saturate-[1.4] transition-opacity duration-500 ease-out ${
                isCurrent ? "opacity-45" : "opacity-0"
              }`}
            />
          );
        })}
        {!activePosterUrl && (
          <div
            className="absolute inset-0 size-full opacity-30"
            style={{
              background:
                "radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--primary) 40%, transparent), transparent 65%)",
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/40 to-black/72" />
      </div>

      {/* Floating top header */}
      <div className="pointer-events-none absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/55 to-transparent">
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
      </div>

      {/* Desktop floating up/down navigation chevrons */}
      {reels.length > 1 && (
        <div className="hidden md:flex flex-col gap-2 absolute right-5 top-1/2 -translate-y-1/2 z-40">
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Previous reel"
            className="size-10 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/15 flex items-center justify-center text-white disabled:opacity-30 cursor-pointer transition-all active:scale-90 shadow-lg"
          >
            <ChevronUp className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex === reels.length - 1}
            aria-label="Next reel"
            className="size-10 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/15 flex items-center justify-center text-white disabled:opacity-30 cursor-pointer transition-all active:scale-90 shadow-lg"
          >
            <ChevronDown className="size-5" />
          </button>
        </div>
      )}

      {/* Vertical scroll-snap Reels feed */}
      <div
        ref={containerRef}
        className="relative z-10 h-full w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar"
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
    </div>
  );
};

export default ReelsPage;
