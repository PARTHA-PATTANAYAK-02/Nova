import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBackButtonClose } from "@/hooks/useBackButtonClose";
import {
  Check,
  CheckCheck,
  MessageCircle,
  Clock,
  Smile,
  MessageSquareReply,
  ImageOff,
  Trash2,
  Ban,
  X,
  Loader2,
  Play,
  Pause,
  Mic,
  Maximize2,
  Download,
  Copy,
  Plus,
  ChevronDown,
  ArrowLeft,
  Star,
  Forward,
  Pin,
  PinOff,
  Info,
  Volume2,
  VolumeX,
  Search,
  CheckSquare,
  Timer,
} from "lucide-react";
import { EllipsisVerticalIcon } from "@animateicons/react/lucide";
import AnimatedIcon from "@/components/common/AnimatedIcon";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import { WALLPAPERS } from "./ChatPage";
import {
  updateMessageReactions,
  clearReactionNotice,
  markStoryAsUnavailable,
  deleteMessageForMe,
  deleteMessageForEveryone,
  toggleStarMessageLocal,
  setPinnedMessage,
  clearAllMessages,
} from "@/redux/chatSlice";
import { apiUrl } from "@/lib/api";
import { getSocketInstance } from "@/redux/socketSlice";
import { getDisplayName } from "@/lib/utils";
import { playReactionSound } from "@/lib/sound";
import useGetAllMessage from "@/hooks/useGetAllMessage";
import useGetRTM from "@/hooks/useGetRTM";
import { ErrorState, LoadingState } from "@/components/common/RequestState";
import EmojiPicker from "./EmojiPicker";
import StoryViewer from "@/components/feed/StoryViewer";
import InChatPostCard from "./InChatPostCard";
import InChatPulseCard from "./InChatPulseCard";
import LinkPreviewCard from "@/components/common/LinkPreviewCard";
import { extractFirstUrl } from "@/lib/linkPreview";

const extractPostId = (text) => {
  if (!text || typeof text !== "string") return null;
  const match = text.match(/(?:https?:\/\/[^\s]+)?\/post\/([a-f0-9]{24})/i);
  return match ? match[1] : null;
};

const extractPulseId = (text) => {
  if (!text || typeof text !== "string") return null;
  const match = text.match(/(?:https?:\/\/[^\s]+)?\/pulse\/([a-f0-9]{24})/i);
  return match ? match[1] : null;
};

const isSameUser = (a, b) => {
  if (!a || !b) return false;
  const idA = (a?._id || a)?.toString();
  const idB = (b?._id || b)?.toString();
  return Boolean(idA && idB && idA === idB);
};

const SENDER_COLORS = [
  "text-emerald-400",
  "text-sky-400",
  "text-violet-400",
  "text-amber-400",
  "text-rose-400",
  "text-cyan-400",
  "text-fuchsia-400",
  "text-teal-400",
];

const getSenderColorClass = (id) => {
  if (!id) return SENDER_COLORS[0];
  const str = id.toString();
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash << 5) - hash + str.charCodeAt(i);
  return SENDER_COLORS[Math.abs(hash) % SENDER_COLORS.length];
};

const isTouchPrimary = () =>
  typeof window !== "undefined" &&
  window.matchMedia &&
  window.matchMedia("(hover: none) and (pointer: coarse)").matches;

const SWIPE_THRESHOLD = 55;
const SWIPE_MAX = 80;

/* ═══ WhatsApp / Telegram Voice Note Player Bubble ═══ */
const VoiceNoteBubble = ({ mediaUrl, duration = 0, isMine }) => {
  const audioRef = useRef(null);
  const waveformRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const initialDuration = Number(duration) > 0 && isFinite(Number(duration)) ? Number(duration) : 0;
  const [audioDuration, setAudioDuration] = useState(initialDuration);
  const [speed, setSpeed] = useState(1);

  // Realistic human speech amplitude distribution (28 bars)
  const waveformHeights = [
    28, 42, 65, 38, 82, 96, 68, 44, 78, 100, 72, 45, 62, 88, 92, 76, 52, 74,
    94, 66, 42, 80, 58, 36, 64, 46, 58, 32,
  ];

  // Update duration when prop changes
  useEffect(() => {
    if (initialDuration > 0 && (!audioDuration || !isFinite(audioDuration))) {
      setAudioDuration(initialDuration);
    }
  }, [initialDuration]);

  // Global singleton: when any voice note plays, pause all other voice notes
  useEffect(() => {
    const handleStopOtherAudio = (e) => {
      if (e.detail?.except !== mediaUrl && isPlaying) {
        if (audioRef.current) {
          audioRef.current.pause();
        }
        setIsPlaying(false);
      }
    };
    window.addEventListener("nova:stop-all-audio", handleStopOtherAudio);
    return () => window.removeEventListener("nova:stop-all-audio", handleStopOtherAudio);
  }, [mediaUrl, isPlaying]);

  // Audio lifecycle & duration detection (handling Chrome WebM Infinity bug)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onLoadedMetadata = () => {
      const d = audio.duration;
      if (d && !isNaN(d) && isFinite(d) && d > 0) {
        setAudioDuration(d);
      } else if (initialDuration > 0) {
        setAudioDuration(initialDuration);
      }
    };

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      // In WebM without duration header, audio.duration is Infinity until currentTime reaches end
      if (!audioDuration || !isFinite(audioDuration) || audioDuration <= 0) {
        if (isFinite(audio.duration) && audio.duration > 0) {
          setAudioDuration(audio.duration);
        } else if (audio.currentTime > initialDuration) {
          setAudioDuration(Math.ceil(audio.currentTime));
        }
      }
    };

    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.pause();
    };
  }, [mediaUrl, initialDuration, audioDuration]);

  const togglePlay = (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      // Pause any other voice notes currently playing
      window.dispatchEvent(
        new CustomEvent("nova:stop-all-audio", { detail: { except: mediaUrl } })
      );
      audio.playbackRate = speed;
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => {
          console.warn("Audio playback prevented:", err);
          setIsPlaying(false);
        });
    }
  };

  const cycleSpeed = (e) => {
    e.stopPropagation();
    const speeds = [1, 1.5, 2];
    const nextIdx = (speeds.indexOf(speed) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx];
    setSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  const effectiveDuration =
    isFinite(audioDuration) && audioDuration > 0
      ? audioDuration
      : initialDuration > 0
      ? initialDuration
      : Math.max(1, currentTime);

  const seekToPosition = (clientX) => {
    const waveform = waveformRef.current;
    const audio = audioRef.current;
    if (!waveform || !audio) return;

    const rect = waveform.getBoundingClientRect();
    const clickX = clientX - rect.left;
    const progress = Math.max(0, Math.min(1, clickX / rect.width));
    const targetTime = progress * effectiveDuration;

    audio.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const handleWaveformClick = (e) => {
    e.stopPropagation();
    seekToPosition(e.clientX);
  };

  const formatAudioTime = (seconds) => {
    if (!seconds || isNaN(seconds) || !isFinite(seconds)) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  const progressPercent = Math.min(
    100,
    Math.max(0, effectiveDuration > 0 ? (currentTime / effectiveDuration) * 100 : 0)
  );

  return (
    <div className="flex flex-col gap-1.5 w-60 sm:w-68 py-1 select-none">
      <audio ref={audioRef} src={mediaUrl} preload="metadata" />

      <div className="flex items-center gap-2.5">
        {/* Play / Pause Circular Button */}
        <button
          type="button"
          onClick={togglePlay}
          className={`size-10 rounded-full flex items-center justify-center shrink-0 shadow-md transition-all active:scale-90 cursor-pointer ${
            isMine
              ? "bg-white text-indigo-600 hover:bg-white/95 hover:shadow-indigo-500/20"
              : "bg-gradient-to-tr from-indigo-500 to-purple-600 text-white hover:opacity-95 shadow-indigo-500/25"
          }`}
          title={isPlaying ? "Pause voice note" : "Play voice note"}
          aria-label={isPlaying ? "Pause voice note" : "Play voice note"}
        >
          {isPlaying ? (
            <Pause className="size-4.5 fill-current" />
          ) : (
            <Play className="size-4.5 fill-current ml-0.5" />
          )}
        </button>

        {/* Waveform Scrubber with Playhead Indicator */}
        <div
          ref={waveformRef}
          className="flex-1 flex items-center gap-[2.5px] h-9 cursor-pointer py-1 relative group/wave"
          onClick={handleWaveformClick}
          title="Click to seek"
        >
          {waveformHeights.map((h, i) => {
            const barPercent = (i / (waveformHeights.length - 1)) * 100;
            const isPlayed = barPercent <= progressPercent;
            return (
              <span
                key={i}
                className="flex-1 rounded-full transition-all duration-150"
                style={{
                  height: `${h}%`,
                  backgroundColor: isPlayed
                    ? isMine
                      ? "#ffffff"
                      : "#818cf8"
                    : isMine
                      ? "rgba(255, 255, 255, 0.35)"
                      : "rgba(255, 255, 255, 0.22)",
                  boxShadow: isPlayed
                    ? isMine
                      ? "0 0 4px rgba(255, 255, 255, 0.6)"
                      : "0 0 4px rgba(129, 140, 248, 0.5)"
                    : "none",
                }}
              />
            );
          })}

          {/* Smooth Playhead Scrubber Dot */}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none transition-all duration-75"
            style={{ left: `${progressPercent}%` }}
          >
            <div
              className={`size-2.5 rounded-full ring-2 shadow-sm ${
                isMine
                  ? "bg-white ring-indigo-400/40 shadow-black/20"
                  : "bg-indigo-400 ring-white/40 shadow-black/30"
              }`}
            />
          </div>
        </div>

        {/* 1x / 1.5x / 2x Speed Toggle Button */}
        <button
          type="button"
          onClick={cycleSpeed}
          className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-full transition-all active:scale-95 cursor-pointer shrink-0 ${
            isMine
              ? "bg-white/20 hover:bg-white/30 text-white border border-white/25"
              : "bg-white/10 hover:bg-white/20 text-white/90 border border-white/10"
          }`}
          title="Playback speed (1x, 1.5x, 2x)"
          aria-label="Toggle playback speed"
        >
          {speed}x
        </button>
      </div>

      {/* Meta Footer: Timer & Voice Note Badge */}
      <div className="flex items-center justify-between text-[11px] px-1 opacity-85 font-medium tracking-tight">
        <span className="font-mono">
          {isPlaying
            ? formatAudioTime(currentTime)
            : formatAudioTime(effectiveDuration)}
        </span>
        <span className="flex items-center gap-1.5 opacity-90">
          <Mic className="size-3.5" strokeWidth={2.2} />
          <span>Voice note</span>
        </span>
      </div>
    </div>
  );
};

/* ═══ Helper to highlight text during search ═══ */
const renderHighlightedText = (text, query) => {
  if (!query || !text) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, i) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark
        key={i}
        className="bg-amber-400 text-black font-semibold rounded-sm px-0.5 shadow-sm"
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
};

/* ═══ Receiver popup — top of chat ═══ */
const ReactionPopup = ({ emoji, name, onClose }) => {
  const particles = Array.from({ length: 12 });
  return (
    <div
      role="status"
      onClick={onClose}
      className="nova-reaction-popup animate-reaction-popup-in cursor-pointer select-none"
      title="Tap to dismiss"
    >
      <div className="nova-reaction-popup__inner">
        <span className="nova-reaction-popup__rings">
          <span className="nova-reaction-popup__ring" />
          <span
            className="nova-reaction-popup__ring"
            style={{ animationDelay: "180ms" }}
          />
        </span>
        <span className="nova-reaction-popup__emoji animate-reaction-emoji-spin">
          {emoji}
        </span>
        <span className="nova-reaction-popup__particles">
          {particles.map((_, i) => {
            const angle = (i / particles.length) * Math.PI * 2;
            const distance = 34 + (i % 3) * 10;
            return (
              <span
                key={i}
                className="nova-reaction-popup__particle animate-reaction-particle"
                style={{
                  background: i % 2 === 0 ? "var(--primary)" : "var(--gold)",
                  "--tx": `${Math.cos(angle) * distance}px`,
                  "--ty": `${Math.sin(angle) * distance}px`,
                  animationDelay: `${(i % 4) * 40}ms`,
                }}
              />
            );
          })}
        </span>
        <span className="nova-reaction-popup__text">{name} reacted</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose?.();
          }}
          className="ml-1 p-0.5 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Dismiss notification"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
};

/* ═══ Ultra-Clean WhatsApp-Style Reaction Details Modal ═══ */
const ReactionDetailsModal = ({
  isOpen,
  onClose,
  message,
  initialEmoji = "ALL",
  currentUser,
  selectedUser,
  onToggleReaction,
}) => {
  const [selectedTab, setSelectedTab] = useState(initialEmoji || "ALL");

  useEffect(() => {
    setSelectedTab(initialEmoji || "ALL");
  }, [initialEmoji, isOpen]);

  useBackButtonClose(Boolean(isOpen && message), onClose);

  if (!isOpen || !message) return null;

  const reactions = message.reactions || [];
  if (reactions.length === 0) return null;

  // Group by emoji
  const emojiCounts = reactions.reduce((acc, r) => {
    acc[r.emoji] = (acc[r.emoji] || 0) + 1;
    return acc;
  }, {});

  const tabs = [
    { key: "ALL", label: `All ${reactions.length}`, emoji: null },
    ...Object.entries(emojiCounts).map(([emoji, count]) => ({
      key: emoji,
      label: count,
      emoji,
    })),
  ];

  const displayedReactions =
    selectedTab === "ALL"
      ? reactions
      : reactions.filter((r) => r.emoji === selectedTab);

  return createPortal(
    <div className="fixed inset-0 z-[9995] flex items-end sm:items-center justify-center p-0 sm:p-4 select-none">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity cursor-pointer"
        onClick={onClose}
      />
      <div className="relative w-full sm:max-w-md bg-[var(--surface)] border border-[var(--border)] rounded-t-3xl sm:rounded-3xl shadow-2xl z-10 overflow-hidden flex flex-col max-h-[80dvh] sm:max-h-[520px] animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2 border-b border-[var(--border)]">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">Reactions</h3>
          <button
            type="button"
            onClick={onClose}
            className="size-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Tab Pills */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 overflow-x-auto no-scrollbar border-b border-[var(--border)] bg-[var(--surface-2)]/50">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSelectedTab(tab.key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all shrink-0 cursor-pointer ${
                selectedTab === tab.key
                  ? "bg-[var(--primary)] text-white shadow-md shadow-[var(--primary)]/30 font-semibold"
                  : "bg-[var(--surface-2)] text-[var(--muted-foreground)] hover:bg-[var(--surface-3)] hover:text-[var(--foreground)]"
              }`}
            >
              {tab.emoji && <span className="text-sm">{tab.emoji}</span>}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Reactions List */}
        <div className="flex-1 overflow-y-auto px-3 py-2 divide-y divide-[var(--border)]/50">
          {displayedReactions.map((r, idx) => {
            const uid = (r.userId?._id || r.userId)?.toString();
            const isMe = isSameUser(uid, currentUser?._id);
            let member = typeof r.userId === "object" ? r.userId : null;
            if (!member && selectedUser?.participants) {
              member = selectedUser.participants.find(
                (p) => (p?._id || p)?.toString() === uid
              );
            }
            const name = isMe ? "You" : getDisplayName(member, "Member");
            const username = member?.username ? `@${member.username}` : "";
            const avatar = member?.profilePicture;

            return (
              <div
                key={idx}
                className="flex items-center justify-between py-2.5 px-2 hover:bg-[var(--surface-2)] rounded-xl transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-full overflow-hidden bg-[var(--surface-2)] ring-1 ring-[var(--border)] shrink-0 flex items-center justify-center text-xs font-bold text-[var(--foreground)]">
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={name}
                        className="size-full object-cover"
                      />
                    ) : (
                      <span>{name.charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs sm:text-sm font-semibold text-[var(--foreground)] truncate">
                      {name}
                    </span>
                    {isMe ? (
                      <button
                        type="button"
                        onClick={() => {
                          onToggleReaction?.(r.emoji);
                          onClose();
                        }}
                        className="text-[11px] text-[var(--primary)] hover:underline text-left cursor-pointer"
                      >
                        Tap to remove reaction
                      </button>
                    ) : (
                      username && (
                        <span className="text-[11px] text-[var(--muted-foreground)] truncate">
                          {username}
                        </span>
                      )
                    )}
                  </div>
                </div>
                <span className="text-xl shrink-0 ml-3">{r.emoji}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ═══ Ultra Mobile-Friendly Futuristic Glass Message Popover ═══ */
const WhatsAppMessagePopover = ({
  anchorEl,
  message,
  currentUser,
  isPinned = false,
  onReply,
  onReact,
  onToggleStar,
  onTogglePin,
  onForward,
  onDelete,
  onViewMedia,
  onToggleSelect,
  onOpenPicker,
  onClose,
}) => {
  const isMine = isSameUser(message?.senderId, currentUser?._id);
  const isDeleted = Boolean(message?.isDeletedForEveryone);
  const hasText = Boolean(message?.message && !isDeleted);
  const isVisualMedia = Boolean(
    message?.mediaUrl && !isDeleted && message?.mediaType !== "audio"
  );
  const isStarred = Boolean(
    message?.starredBy?.some((id) => isSameUser(id, currentUser?._id))
  );

  const popoverRef = useRef(null);

  // Synchronous accurate initial placement — avoids any layout jumps or dropping from top to bottom
  const [pos, setPos] = useState(() => {
    if (!anchorEl || typeof window === "undefined") {
      return {
        top: 120,
        right: isMine ? 16 : undefined,
        left: isMine ? undefined : 16,
        placeAbove: false,
        ready: false,
      };
    }
    const a = anchorEl.getBoundingClientRect();
    const screenW = window.innerWidth;
    const screenH = window.innerHeight;
    const isMobile = screenW < 640;
    const margin = isMobile ? 12 : 20;
    const estimatedHeight = 280;
    const estimatedWidth = isMobile ? 260 : 280;

    const spaceAbove = a.top - margin;
    const spaceBelow = screenH - a.bottom - margin;

    // Flip above if space below is too small, or if in lower half and fits above
    const placeAbove =
      spaceBelow < estimatedHeight + 8
        ? true
        : spaceAbove >= estimatedHeight + 8
        ? a.top > screenH / 2
        : spaceAbove > spaceBelow;

    let top = placeAbove
      ? a.top - estimatedHeight - 8
      : a.bottom + 8;

    top = Math.max(margin, Math.min(screenH - estimatedHeight - margin, top));

    let right = undefined;
    let left = undefined;

    if (isMine) {
      const distFromRight = screenW - a.right;
      const maxRight = Math.max(margin, screenW - estimatedWidth - margin);
      right = Math.max(margin, Math.min(maxRight, distFromRight));
    } else {
      const maxLeft = Math.max(margin, screenW - estimatedWidth - margin);
      left = Math.max(margin, Math.min(maxLeft, a.left));
    }

    return { top, right, left, placeAbove, ready: true };
  });

  const POPULAR_EMOJIS = ["❤️", "👍", "😂", "🔥", "😮", "😢", "🙏"];

  const handleCopy = (e) => {
    e?.stopPropagation();
    if (message?.message) {
      navigator.clipboard.writeText(message.message);
      toast.success("Message copied to clipboard");
      onClose();
    }
  };

  const computeCoords = useCallback(() => {
    if (!anchorEl || !popoverRef.current || typeof window === "undefined") return;
    const a = anchorEl.getBoundingClientRect();
    const screenW = window.innerWidth;
    const screenH = window.innerHeight;
    const isMobile = screenW < 640;
    const margin = isMobile ? 12 : 20;

    // Use unscaled layout height / width to avoid CSS transform scale distortion
    const height = popoverRef.current.offsetHeight || 280;
    const width = popoverRef.current.offsetWidth || (isMobile ? 260 : 280);

    const spaceAbove = a.top - margin;
    const spaceBelow = screenH - a.bottom - margin;

    const placeAbove =
      spaceBelow < height + 8
        ? true
        : spaceAbove >= height + 8
        ? a.top > screenH / 2
        : spaceAbove > spaceBelow;

    let top = placeAbove
      ? a.top - height - 8
      : a.bottom + 8;

    top = Math.max(margin, Math.min(screenH - height - margin, top));

    let right = undefined;
    let left = undefined;

    if (isMine) {
      const distFromRight = screenW - a.right;
      const maxRight = Math.max(margin, screenW - width - margin);
      right = Math.max(margin, Math.min(maxRight, distFromRight));
    } else {
      const maxLeft = Math.max(margin, screenW - width - margin);
      left = Math.max(margin, Math.min(maxLeft, a.left));
    }

    setPos({ top, right, left, placeAbove, ready: true });
  }, [anchorEl, isMine]);

  useLayoutEffect(() => {
    computeCoords();
  }, [computeCoords]);

  useEffect(() => {
    if (!anchorEl) return undefined;
    const reposition = () => computeCoords();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [anchorEl, computeCoords]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  if (!message) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9990] select-none"
      style={{ touchAction: "manipulation" }}
    >
      {/* Click-outside backdrop with subtle blur */}
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[4px] cursor-pointer nova-popover-backdrop"
        onClick={onClose}
      />

      {/* Floating Popover Container anchored directly at the bubble */}
      <div
        ref={popoverRef}
        style={{
          position: "fixed",
          top: `${pos.top}px`,
          ...(pos.right !== undefined ? { right: `${pos.right}px` } : {}),
          ...(pos.left !== undefined ? { left: `${pos.left}px` } : {}),
          maxHeight: "calc(100dvh - 24px)",
          maxWidth: "calc(100vw - 24px)",
          visibility: pos.ready ? "visible" : "hidden",
          "--popover-origin": isMine
            ? pos.placeAbove
              ? "bottom right"
              : "top right"
            : pos.placeAbove
            ? "bottom left"
            : "top left",
        }}
        className={`z-[9991] pointer-events-none flex flex-col gap-1.5 box-border ${
          pos.placeAbove ? "nova-popover-content-above" : "nova-popover-content-below"
        } ${isMine ? "items-end" : "items-start"}`}
      >
        {/* Futuristic Glass Reaction Pill (Popular Emojis + More) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--border)] rounded-full px-2 sm:px-2.5 py-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.45),0_0_20px_rgba(139,92,246,0.18)] ring-1 ring-[var(--border)]/50 max-w-full box-border"
        >
          {POPULAR_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReact(emoji);
                onClose();
              }}
              className="size-7 sm:size-8 rounded-full flex items-center justify-center text-lg sm:text-2xl nova-popover-emoji-item cursor-pointer shrink-0"
            >
              {emoji}
            </button>
          ))}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              onOpenPicker?.();
            }}
            className="size-7 sm:size-7.5 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-all cursor-pointer shrink-0 ml-0.5"
            title="More emojis"
          >
            <Plus className="size-3.5 sm:size-4" strokeWidth={2.4} />
          </button>
        </div>

        {/* Futuristic Glass Context Menu Card */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto w-48 sm:w-52 bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--border)] rounded-2xl p-1.5 shadow-[0_22px_50px_rgba(0,0,0,0.5),0_0_24px_rgba(59,130,246,0.14)] ring-1 ring-[var(--border)]/50 flex flex-col gap-0.5"
        >
          {/* Reply */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReply(message);
              onClose();
            }}
            className="flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-[var(--foreground)]/90 hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] active:bg-[var(--surface-2)]/80 transition-all text-left cursor-pointer group/btn"
          >
            <div className="size-6 sm:size-6.5 rounded-lg bg-[var(--primary)]/20 text-[var(--primary)] ring-1 ring-[var(--primary)]/30 flex items-center justify-center shrink-0 group-hover/btn:scale-110 transition-transform">
              <MessageSquareReply className="size-3.5" />
            </div>
            <span>Reply</span>
          </button>

          {/* Star / Unstar */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              onToggleStar?.(message);
            }}
            className="flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-[var(--foreground)]/90 hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] active:bg-[var(--surface-2)]/80 transition-all text-left cursor-pointer group/btn"
          >
            <div
              className={`size-6 sm:size-6.5 rounded-lg ${
                isStarred
                  ? "bg-amber-400/20 text-amber-500 dark:text-amber-400 ring-1 ring-amber-400/40"
                  : "bg-amber-500/20 text-amber-500 dark:text-amber-400 ring-1 ring-amber-500/30"
              } flex items-center justify-center shrink-0 group-hover/btn:scale-110 transition-transform`}
            >
              <Star className={`size-3.5 ${isStarred ? "fill-amber-400" : ""}`} />
            </div>
            <span>{isStarred ? "Unstar" : "Star"}</span>
          </button>

          {/* Pin / Unpin to Top */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              onTogglePin?.(message);
            }}
            className="flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-[var(--foreground)]/90 hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] active:bg-[var(--surface-2)]/80 transition-all text-left cursor-pointer group/btn"
          >
            <div
              className={`size-6 sm:size-6.5 rounded-lg ${
                isPinned
                  ? "bg-violet-500/25 text-violet-600 dark:text-violet-300 ring-1 ring-violet-500/40"
                  : "bg-violet-500/20 text-violet-500 dark:text-violet-400 ring-1 ring-violet-500/30"
              } flex items-center justify-center shrink-0 group-hover/btn:scale-110 transition-transform`}
            >
              {isPinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
            </div>
            <span>{isPinned ? "Unpin" : "Pin to Top"}</span>
          </button>

          {/* Forward Message */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              onForward?.(message);
            }}
            className="flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-[var(--foreground)]/90 hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] active:bg-[var(--surface-2)]/80 transition-all text-left cursor-pointer group/btn"
          >
            <div className="size-6 sm:size-6.5 rounded-lg bg-sky-500/20 text-sky-500 dark:text-sky-400 ring-1 ring-sky-500/30 flex items-center justify-center shrink-0 group-hover/btn:scale-110 transition-transform">
              <Forward className="size-3.5" />
            </div>
            <span>Forward</span>
          </button>

          {/* Copy Text */}
          {hasText && (
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-[var(--foreground)]/90 hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] active:bg-[var(--surface-2)]/80 transition-all text-left cursor-pointer group/btn"
            >
              <div className="size-6 sm:size-6.5 rounded-lg bg-emerald-500/20 text-emerald-500 dark:text-emerald-400 ring-1 ring-emerald-500/30 flex items-center justify-center shrink-0 group-hover/btn:scale-110 transition-transform">
                <Copy className="size-3.5" />
              </div>
              <span>Copy Text</span>
            </button>
          )}

          {/* View Full Media (Images / Videos only, NOT Audio) */}
          {isVisualMedia && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onViewMedia();
                onClose();
              }}
              className="flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-[var(--foreground)]/90 hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] active:bg-[var(--surface-2)]/80 transition-all text-left cursor-pointer group/btn"
            >
              <div className="size-6 sm:size-6.5 rounded-lg bg-cyan-500/20 text-cyan-500 dark:text-cyan-400 ring-1 ring-cyan-500/30 flex items-center justify-center shrink-0 group-hover/btn:scale-110 transition-transform">
                <Maximize2 className="size-3.5" />
              </div>
              <span>View Media</span>
            </button>
          )}

          {/* Select Message */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              onToggleSelect?.(message._id);
            }}
            className="flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-[var(--foreground)]/90 hover:bg-[var(--surface-2)] hover:text-[var(--foreground)] active:bg-[var(--surface-2)]/80 transition-all text-left cursor-pointer group/btn"
          >
            <div className="size-6 sm:size-6.5 rounded-lg bg-indigo-500/20 text-indigo-500 dark:text-indigo-400 ring-1 ring-indigo-500/30 flex items-center justify-center shrink-0 group-hover/btn:scale-110 transition-transform">
              <CheckSquare className="size-3.5" />
            </div>
            <span>Select</span>
          </button>

          <div className="my-0.5 h-px bg-[var(--border)]" />

          {/* Delete Message */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              onDelete(message);
            }}
            className="flex items-center gap-2.5 w-full px-2.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold text-red-500 dark:text-red-400 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-300 active:bg-red-500/25 transition-all text-left cursor-pointer group/btn"
          >
            <div className="size-6 sm:size-6.5 rounded-lg bg-rose-500/20 text-rose-500 dark:text-rose-400 ring-1 ring-rose-500/30 flex items-center justify-center shrink-0 group-hover/btn:scale-110 transition-transform">
              <Trash2 className="size-3.5" />
            </div>
            <span>Delete</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

const Messages = ({
  selectedUser,
  onReplyMessage,
  searchQuery = "",
  activeSearchId = null,
  selectedMessageIds = [],
  onToggleSelectMessage,
  currentWallpaper = "default",
  onForwardSingleMessage,
}) => {
  const { isTyping, typingText } = useGetRTM();
  const messageRequest = useGetAllMessage();

  const { messages, reactionNotice, pinnedMessage } = useSelector((s) => s.chat);
  const { user } = useSelector((s) => s.auth);
  const dispatch = useDispatch();

  const handleToggleStar = async (msg) => {
    if (!msg?._id) return;
    try {
      dispatch(toggleStarMessageLocal({ messageId: msg._id, userId: user?._id }));
      const res = await axios.post(
        apiUrl(`/api/v1/message/star/${msg._id}`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success(res.data.isStarred ? "Message starred" : "Message unstarred");
      }
    } catch (err) {
      dispatch(toggleStarMessageLocal({ messageId: msg._id, userId: user?._id }));
      toast.error(err.response?.data?.message || "Failed to update star");
    }
  };

  const handleTogglePin = async (msg) => {
    if (!msg?._id || !selectedUser?._id) return;
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/message/pin/${selectedUser._id}/${msg._id}`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        dispatch(setPinnedMessage(res.data.pinnedMessage));
        toast.success(res.data.message || (res.data.isPinned ? "Message pinned to top" : "Message unpinned"));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to pin message");
    }
  };

  const scrollContainerRef = useRef(null);
  const contentWrapperRef = useRef(null);
  const bottomSentinelRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const highlightTimerRef = useRef(null);
  const seenIdsRef = useRef(new Set());
  const longPressTimerRef = useRef(null);
  const isLongPressTriggeredRef = useRef(false);

  const activeWallpaperConfig = useMemo(() => {
    return (
      WALLPAPERS?.find((w) => w.id === currentWallpaper) ||
      WALLPAPERS?.[0] || { style: {} }
    );
  }, [currentWallpaper]);

  const [newIds, setNewIds] = useState(new Set());
  const [highlightedMessageId, setHighlightedMessageId] = useState(null);
  const [openPickerFor, setOpenPickerFor] = useState(null);
  const [anchorEl, setAnchorEl] = useState(null);
  const [reactingMessageId, setReactingMessageId] = useState(null);
  const [reactionPopup, setReactionPopup] = useState(null);
  const reactionPopupTimerRef = useRef(null);
  const [justReacted, setJustReacted] = useState(null);
  const [isTouch, setIsTouch] = useState(false);
  const [actionsFor, setActionsFor] = useState(null);
  const [actionsAnchorEl, setActionsAnchorEl] = useState(null);
  const [activeStoryViewer, setActiveStoryViewer] = useState(null);
  const [openingStory, setOpeningStory] = useState(false);
  const [deleteTargetMessage, setDeleteTargetMessage] = useState(null);
  const [reactionDetailsFor, setReactionDetailsFor] = useState(null);
  
  const [deletingMessage, setDeletingMessage] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState(null);

  useBackButtonClose(Boolean(lightboxMedia), () => setLightboxMedia(null));
  useBackButtonClose(Boolean(deleteTargetMessage), () => {
    if (!deletingMessage) setDeleteTargetMessage(null);
  });
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    stickToBottomRef.current = true;
    // Scroll only the chat container directly (never fight with outer viewport via scrollIntoView)
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

    const handleDeleteMessage = async (deleteType) => {
    if (!deleteTargetMessage?._id || deletingMessage) return;
    try {
      setDeletingMessage(true);
      await axios.post(
        apiUrl(`/api/v1/message/delete/${deleteTargetMessage._id}`),
        { deleteType },
        { withCredentials: true }
      );
      if (deleteType === "everyone") {
        dispatch(
          deleteMessageForEveryone({
            messageId: deleteTargetMessage._id,
            deletedAt: new Date().toISOString(),
          })
        );
        toast.success("Message deleted for everyone");
      } else {
        dispatch(deleteMessageForMe({ messageId: deleteTargetMessage._id }));
        toast.success("Message deleted for you");
      }
      setDeleteTargetMessage(null);
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to delete message");
    } finally {
      setDeletingMessage(false);
    }
  };

  const handleOpenStory = async (storyId) => {
    if (!storyId || openingStory) return;
    try {
      setOpeningStory(true);
      const res = await axios.get(apiUrl(`/api/v1/story/${storyId}`), {
        withCredentials: true,
      });
      if (res.data?.success && res.data.story) {
        setActiveStoryViewer({
          stories: [res.data.story],
          userIndex: 0,
          itemIndex: 0,
        });
      } else {
        toast.error("This story is no longer available.");
      }
    } catch (err) {
      const msg =
        err.response?.data?.message || "This story is no longer available.";
      toast.error(msg);
    } finally {
      setOpeningStory(false);
    }
  };

  const [swipeFor, setSwipeFor] = useState({ msgId: null, offset: 0 });
  const swipeRef = useRef(null);
  const suppressTapRef = useRef(false);

  useEffect(() => {
    setIsTouch(isTouchPrimary());
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        setActionsFor(null);
        setOpenPickerFor(null);
        setAnchorEl(null);
        setLightboxMedia(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Close action sheet when pressing Escape */

  /* ---------- Realtime story deletion / expiry listener ---------- */
  useEffect(() => {
    const socket = getSocketInstance();
    if (!socket) return undefined;
    const handleStoryUnavailable = (data) => {
      if (data?.storyId) {
        dispatch(
          markStoryAsUnavailable({
            storyId: data.storyId,
            isDeleted: Boolean(data.isDeleted ?? true),
          })
        );
      }
    };
    socket.on("storyDeleted", handleStoryUnavailable);
    socket.on("storyRefUnavailable", handleStoryUnavailable);

    const handleDeletedForEveryone = ({ messageId, deletedAt }) => {
      if (messageId) {
        dispatch(deleteMessageForEveryone({ messageId, deletedAt }));
      }
    };
    const handleDeletedForMe = ({ messageId }) => {
      if (messageId) {
        dispatch(deleteMessageForMe({ messageId }));
      }
    };
    const handleConversationCleared = (data) => {
      if (
        data?.otherUserId?.toString() === selectedUser?._id?.toString() ||
        data?.otherUserId?.toString() === user?._id?.toString()
      ) {
        dispatch(clearAllMessages());
      }
    };

    socket.on("messageDeletedForEveryone", handleDeletedForEveryone);
    socket.on("messageDeletedForMe", handleDeletedForMe);
    socket.on("conversationCleared", handleConversationCleared);

    return () => {
      socket.off("storyDeleted", handleStoryUnavailable);
      socket.off("storyRefUnavailable", handleStoryUnavailable);
      socket.off("messageDeletedForEveryone", handleDeletedForEveryone);
      socket.off("messageDeletedForMe", handleDeletedForMe);
      socket.off("conversationCleared", handleConversationCleared);
    };
  }, [dispatch]);

  /* ---------- receiver popup ---------- */
  useEffect(() => {
    if (
      !reactionNotice?.emoji ||
      reactionNotice.actorId === user?._id ||
      reactionNotice.conversationUserId !== selectedUser?._id
    )
      return;

    let actorName = reactionNotice.actorName;
    if (!actorName && selectedUser?.isGroup && selectedUser.participants) {
      const p = selectedUser.participants.find(
        (m) => (m?._id || m)?.toString() === reactionNotice.actorId?.toString()
      );
      if (p) actorName = getDisplayName(p);
    }
    if (!actorName) {
      actorName = getDisplayName(selectedUser, "Someone");
    }

    setReactionPopup({
      emoji: reactionNotice.emoji,
      actorName,
    });
    playReactionSound();
    dispatch(clearReactionNotice());

    if (reactionPopupTimerRef.current) {
      clearTimeout(reactionPopupTimerRef.current);
    }
    reactionPopupTimerRef.current = setTimeout(() => {
      setReactionPopup(null);
      reactionPopupTimerRef.current = null;
    }, 2000); // Stays on screen for exactly 2 seconds then auto-dismisses
  }, [
    reactionNotice?.timestamp,
    reactionNotice?.emoji,
    reactionNotice?.actorId,
    reactionNotice?.actorName,
    reactionNotice?.conversationUserId,
    selectedUser?._id,
    selectedUser?.isGroup,
    selectedUser?.participants,
    user?._id,
    dispatch,
  ]);

  useEffect(() => {
    return () => {
      if (reactionPopupTimerRef.current) {
        clearTimeout(reactionPopupTimerRef.current);
      }
    };
  }, []);

  const formatMessageTime = (createdAt) => {
    if (!createdAt) return "";
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(createdAt));
  };

  const getFirstName = (person) => getDisplayName(person, "User");

  /* ---------- reaction ---------- */
  const handleReaction = async (message, emoji) => {
    if (reactingMessageId) return;

    const current = message.reactions?.find(
      (r) => isSameUser(r.userId, user?._id)
    );
    const nextEmoji = current?.emoji === emoji ? null : emoji;

    setJustReacted({ messageId: message._id, emoji });
    setTimeout(() => setJustReacted(null), 800);
    playReactionSound();

    try {
      setReactingMessageId(message._id);
      const response = await axios.patch(
        apiUrl(`/api/v1/message/${selectedUser._id}/reaction/${message._id}`),
        { emoji: nextEmoji },
        { withCredentials: true }
      );
      dispatch(
        updateMessageReactions({
          messageId: message._id,
          reactions: response.data.reactions,
        })
      );
      setOpenPickerFor(null);
      setAnchorEl(null);
    } catch (error) {
      toast.error(
        error.response?.data?.message || "Unable to react to message."
      );
    } finally {
      setReactingMessageId(null);
    }
  };

  /* ═══ WhatsApp-style Blue Ticks ═══ */
  const MessageStatus = ({ status }) => {
    if (status === "sending")
      return (
        <Clock className="size-3 text-white/60 animate-pulse" strokeWidth={2} />
      );
    if (status === "seen")
      return (
        <CheckCheck
          className="size-3.5 text-[#38bdf8] drop-shadow-[0_0_8px_rgba(56,189,248,0.7)]"
          strokeWidth={2.6}
        />
      );
    if (status === "delivered")
      return <CheckCheck className="size-3 text-white/80" strokeWidth={2.4} />;
    return <Check className="size-3 text-white/70" strokeWidth={2.4} />;
  };

  useEffect(() => {
    seenIdsRef.current = new Set();
    setNewIds(new Set());
    setOpenPickerFor(null);
    setAnchorEl(null);
    setHighlightedMessageId(null);
    setSwipeFor({ msgId: null, offset: 0 });
    setActionsFor(null);
    swipeRef.current = null;
  }, [selectedUser?._id]);

  useEffect(() => () => clearTimeout(highlightTimerRef.current), []);

  /* ---------- reply triggers ---------- */
  const triggerReply = (msg) => {
    if (!msg || msg.__optimistic || msg.status === "sending") return;
    setActionsFor(null);
    setActionsAnchorEl(null);
    onReplyMessage?.(msg);
  };

  const startLongPress = (msg, e) => {
    if (msg.__optimistic || msg.status === "sending") return;
    isLongPressTriggeredRef.current = false;
    clearTimeout(longPressTimerRef.current);
    const targetEl = e?.currentTarget || (typeof document !== "undefined" ? document.getElementById(`message-${msg._id}`) : null);

    longPressTimerRef.current = setTimeout(() => {
      isLongPressTriggeredRef.current = true;
      suppressTapRef.current = true;
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(40);
        } catch {
          // Ignore vibration API errors on unsupported devices
        }
      }
      if (selectedMessageIds?.length > 0) {
        onToggleSelectMessage?.(msg._id);
      } else {
        setActionsAnchorEl(targetEl);
        setActionsFor(msg);
      }
      setTimeout(() => {
        suppressTapRef.current = false;
      }, 350);
    }, 380);
  };

  const cancelLongPress = () => {
    clearTimeout(longPressTimerRef.current);
  };

  const handleBubbleTouchStart = (msgId, e) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    swipeRef.current = {
      msgId,
      startX: touch.clientX,
      startY: touch.clientY,
      swiping: false,
      cancelled: false,
    };
  };

  const handleBubbleTouchMove = (e) => {
    const ref = swipeRef.current;
    if (!ref || ref.cancelled) {
      cancelLongPress();
      return;
    }
    const touch = e.touches[0];
    const dx = touch.clientX - ref.startX;
    const dy = touch.clientY - ref.startY;

    // Movement cancels long press so scrolling does not accidentally trigger the action menu
    if (Math.abs(dy) > 6 || Math.abs(dx) > 6) {
      cancelLongPress();
    }

    if (!ref.swiping && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
      ref.cancelled = true;
      setSwipeFor({ msgId: null, offset: 0 });
      return;
    }

    if (dx > 8 && Math.abs(dx) > Math.abs(dy)) {
      cancelLongPress();
      ref.swiping = true;
      const offset = Math.min(dx, SWIPE_MAX);
      setSwipeFor({ msgId: ref.msgId, offset });
    }
  };

  const handleBubbleTouchEnd = () => {
    cancelLongPress();
    const ref = swipeRef.current;
    if (!ref) return;
    const { msgId, swiping, cancelled } = ref;
    const finalOffset = swipeFor.offset;
    swipeRef.current = null;

    if (swiping) {
      suppressTapRef.current = true;
      setTimeout(() => {
        suppressTapRef.current = false;
      }, 350);
    }

    if (!cancelled && swiping && finalOffset >= SWIPE_THRESHOLD) {
      const msg = messages.find((m) => m._id === msgId);
      triggerReply(msg);
    }

    setSwipeFor({ msgId: null, offset: 0 });
  };

  const handleBubbleClick = (e, msg) => {
    if (suppressTapRef.current || isLongPressTriggeredRef.current) {
      isLongPressTriggeredRef.current = false;
      return;
    }
    e.stopPropagation();
    if (msg.__optimistic || msg.status === "sending") return;

    // In WhatsApp-style multi-select mode, clicking a message toggles its selection
    if (selectedMessageIds?.length > 0) {
      onToggleSelectMessage?.(msg._id);
      return;
    }

    // On touch devices / mobile, single tap does nothing (prevents mistouches during scrolling/tapping)
    const isTouchDevice =
      typeof window !== "undefined" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768);

    if (isTouchDevice) {
      return;
    }

    // On desktop, single click toggles the WhatsApp popover
    const currentTarget = e.currentTarget;
    setActionsFor((cur) => {
      if (cur?._id === msg._id) {
        setActionsAnchorEl(null);
        return null;
      }
      setActionsAnchorEl(currentTarget);
      return msg;
    });
  };

  const jumpToMessage = (messageId) => {
    const container = scrollContainerRef.current;
    const target = document.getElementById(`message-${messageId}`);
    if (!container || !target) return;

    const targetTop =
      target.getBoundingClientRect().top -
      container.getBoundingClientRect().top +
      container.scrollTop;
    container.scrollTo({
      top: targetTop - container.clientHeight / 2 + target.clientHeight / 2,
      behavior: "smooth",
    });

    setHighlightedMessageId(messageId);
    clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(
      () => setHighlightedMessageId(null),
      2000
    );
  };

  /* Scroll to active search match */
  useEffect(() => {
    if (activeSearchId) {
      jumpToMessage(activeSearchId);
    }
  }, [activeSearchId]);

  useEffect(() => {
    if (!messages?.length) return;
    const isInitialLoad = seenIdsRef.current.size === 0;
    const incoming = messages.filter(
      (m) => !seenIdsRef.current.has(m._id) && !m.__optimistic
    );
    incoming.forEach((m) => seenIdsRef.current.add(m._id));
    messages.forEach((m) => {
      if (!seenIdsRef.current.has(m._id)) seenIdsRef.current.add(m._id);
    });

    if (!isInitialLoad && incoming.length > 0) {
      setNewIds(new Set(incoming.map((m) => m._id)));
      const timer = setTimeout(() => setNewIds(new Set()), 800);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [messages]);

  const isNearBottom = () => {
    const el = scrollContainerRef.current;
    if (!el) return true;
    const d = el.scrollHeight - el.scrollTop - el.clientHeight;
    return d <= 180;
  };

  const lastMsgIdRef = useRef(null);
  const isInitialScrollDoneRef = useRef(false);

  useEffect(() => {
    isInitialScrollDoneRef.current = false;
    stickToBottomRef.current = true;
    lastMsgIdRef.current = null;
    setShowScrollBottom(false);
    setUnreadWhileScrolled(0);
  }, [selectedUser?._id]);

  /* Immediate layout snap once the active chat finishes loading so the latest message always opens */
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (el && !messageRequest.loading && messages?.length && !isInitialScrollDoneRef.current) {
      el.scrollTop = el.scrollHeight;
      stickToBottomRef.current = true;
    }
  }, [messageRequest.loading, messages?.length, selectedUser?._id]);

  /* Multi-phase initial scroll to bottom when opening chat / messages load (ALWAYS opens to latest message) */
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || messageRequest.loading || !messages?.length) return;

    if (!isInitialScrollDoneRef.current) {
      const snap = () => {
        if (el && stickToBottomRef.current) {
          el.scrollTop = el.scrollHeight;
        }
      };

      snap();
      const r1 = requestAnimationFrame(snap);
      const t1 = setTimeout(snap, 60);
      const t2 = setTimeout(snap, 180);
      const t3 = setTimeout(() => {
        snap();
        isInitialScrollDoneRef.current = true;
      }, 360);

      return () => {
        cancelAnimationFrame(r1);
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    }
  }, [messageRequest.loading, messages?.length, selectedUser?._id]);

  /* Keep pinned to bottom whenever content or viewport grows (images/videos loading,
     typing indicator appearing, mobile keyboard opening) — ONLY when user is at bottom! */
  useEffect(() => {
    const scrollEl = scrollContainerRef.current;
    const contentEl = contentWrapperRef.current;
    if (!scrollEl || typeof ResizeObserver === "undefined") return undefined;

    const keepAtBottom = () => {
      if (!stickToBottomRef.current) return;
      scrollEl.scrollTop = scrollEl.scrollHeight;
    };

    const ro = new ResizeObserver(keepAtBottom);
    if (contentEl) ro.observe(contentEl);
    ro.observe(scrollEl);
    return () => ro.disconnect();
  }, [selectedUser?._id, messageRequest.loading, messages?.length]);

  /* Auto scroll on incoming / newly sent messages */
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || messageRequest.loading || !messages?.length) return;

    const latestMsg = messages[messages.length - 1];
    const prevLastId = lastMsgIdRef.current;
    const isNewBottomMessage = Boolean(latestMsg && latestMsg._id !== prevLastId);
    lastMsgIdRef.current = latestMsg?._id;

    if (isNewBottomMessage) {
      const isNear = isNearBottom();
      const isMyMessage = isSameUser(latestMsg.senderId, user?._id);
      if (isNear || stickToBottomRef.current || isMyMessage || !isInitialScrollDoneRef.current) {
        const shouldSmooth = Boolean(prevLastId && isInitialScrollDoneRef.current);
        requestAnimationFrame(() => scrollToBottom(shouldSmooth));
      } else {
        setUnreadWhileScrolled((prev) => prev + 1);
      }
    }
  }, [messages, messageRequest.loading, scrollToBottom, user?._id]);

  /* Auto scroll when opponent starts typing so the typing indicator is always visible */
  useEffect(() => {
    if (!isTyping || messageRequest.loading) return;
    if (stickToBottomRef.current || isNearBottom()) {
      requestAnimationFrame(() => scrollToBottom(true));
    }
  }, [isTyping, typingText, messageRequest.loading, scrollToBottom]);

  const scrollRafRef = useRef(null);
  const handleScroll = () => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = scrollContainerRef.current;
      if (!el) return;

      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      stickToBottomRef.current = distanceFromBottom <= 140;
      const isFar = distanceFromBottom > 220;
      setShowScrollBottom((prev) => (prev !== isFar ? isFar : prev));
      if (!isFar) {
        setUnreadWhileScrolled((prev) => (prev !== 0 ? 0 : prev));
      }

    // Auto-load older messages when user scrolls near top
    if (
      el.scrollTop <= 80 &&
      messageRequest.hasMore &&
      !messageRequest.loadingMore &&
      messages?.length > 0
    ) {
      const oldestId = messages[0]._id;
      const prevScrollHeight = el.scrollHeight;
      const prevScrollTop = el.scrollTop;

      messageRequest.loadOlderMessages(oldestId).then((loaded) => {
        if (loaded && el) {
          requestAnimationFrame(() => {
            el.scrollTop = el.scrollHeight - prevScrollHeight + prevScrollTop;
          });
        }
      });
    }
    });
  };

  return (
    <div className="nova-messages" style={activeWallpaperConfig?.style}>
      {reactionPopup && (
        <ReactionPopup
          emoji={reactionPopup.emoji}
          name={reactionPopup.actorName}
          onClose={() => {
            if (reactionPopupTimerRef.current) {
              clearTimeout(reactionPopupTimerRef.current);
              reactionPopupTimerRef.current = null;
            }
            setReactionPopup(null);
          }}
        />
      )}

      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="nova-messages__scroll"
      >
        <div ref={contentWrapperRef} className="flex flex-col gap-[2px] w-full min-h-full shrink-0">
        {messageRequest.loading ? (
          <LoadingState message="Loading messages…" />
        ) : messageRequest.error ? (
          <ErrorState
            message={messageRequest.error}
            onRetry={messageRequest.retry}
          />
        ) : messages?.length === 0 ? (
          <div className="nova-messages__empty">
            <div className="nova-messages__empty-orb">
              <MessageCircle className="size-5" strokeWidth={1.8} />
            </div>
            <p className="nova-messages__empty-title">No messages yet</p>
            <p className="nova-messages__empty-sub">
              Say hi to start the conversation.
            </p>
          </div>
        ) : (
          <>
            {messageRequest.loadingMore && (
              <div className="flex items-center justify-center py-2.5 gap-2 text-xs text-[var(--muted-foreground)] animate-fade-in">
                <Loader2 className="size-3.5 animate-spin text-[var(--primary)]" />
                <span>Loading earlier messages…</span>
              </div>
            )}
            {messageRequest.hasMore && !messageRequest.loadingMore && (
              <div className="flex justify-center py-2">
                <button
                  type="button"
                  onClick={() => {
                    const el = scrollContainerRef.current;
                    if (!el || !messages?.length) return;
                    const prevScrollHeight = el.scrollHeight;
                    messageRequest
                      .loadOlderMessages(messages[0]._id)
                      .then((loaded) => {
                        if (loaded && el) {
                          requestAnimationFrame(() => {
                            el.scrollTop = el.scrollHeight - prevScrollHeight;
                          });
                        }
                      });
                  }}
                  className="text-[11px] font-medium text-[var(--primary)] hover:underline px-3 py-1 rounded-full bg-[var(--surface-2)]/80 border border-[var(--border)]/60 transition-colors"
                >
                  Load earlier messages
                </button>
              </div>
            )}
            {messages?.map((msg, index) => {
              if (msg.messageType === "system") {
                return (
                  <div key={msg._id || index} className="w-full flex justify-center my-2.5 select-none px-4">
                    <div className="max-w-md px-3.5 py-1 rounded-full bg-white/[0.08] dark:bg-white/[0.06] backdrop-blur-md border border-white/10 text-white/75 text-[11.5px] font-medium text-center shadow-xs">
                      {msg.message}
                    </div>
                  </div>
                );
              }

              const isMine = isSameUser(msg.senderId, user?._id);
              const prev = messages[index - 1];
              const sameAsPrev = prev && isSameUser(prev.senderId, msg.senderId);
              const next = messages[index + 1];
              const sameAsNext = next && isSameUser(next.senderId, msg.senderId);

              const shouldAnimate = newIds.has(msg._id);
              const isPending = msg.__optimistic || msg.status === "sending";
              const isPickerOpen = openPickerFor === msg._id;
              const isActionsOpen = actionsFor?._id === msg._id;
              const isReplyable = !isPending && !msg.isDeletedForEveryone;

              const burstEmoji =
                justReacted?.messageId === msg._id ? justReacted.emoji : null;

              const grouped = Object.entries(
                (msg.reactions || []).reduce((acc, r) => {
                  acc[r.emoji] = (acc[r.emoji] || 0) + 1;
                  return acc;
                }, {})
              );

              const isSwiping = swipeFor.msgId === msg._id;
              const swipeOffset = isSwiping ? swipeFor.offset : 0;
              const swipeProgress = Math.min(swipeOffset / SWIPE_THRESHOLD, 1);

              const isSelected = selectedMessageIds?.includes(msg._id);

              return (
                <div
                  key={msg._id}
                  id={`message-${msg._id}`}
                  className={`nova-msg-row ${
                    isMine ? "is-mine" : "is-theirs"
                  } ${sameAsPrev ? "is-tight" : ""} ${
                    shouldAnimate
                      ? isMine
                        ? "animate-message-in-mine"
                        : "animate-message-in-theirs"
                      : ""
                  } ${
                    isSelected
                      ? "bg-[var(--primary)]/15 ring-1 ring-[var(--primary)]/40 rounded-2xl px-2 py-0.5"
                      : ""
                  }`}
                >
                  {/* WhatsApp-style selection checkbox in multi-select mode */}
                  {selectedMessageIds?.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSelectMessage?.(msg._id);
                      }}
                      className="size-7 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 cursor-pointer self-center z-10"
                    >
                      {isSelected ? (
                        <div className="size-5 rounded-full bg-[var(--primary)] text-white flex items-center justify-center shadow-[0_0_12px_rgba(139,92,246,0.7)] animate-in zoom-in-75 duration-150">
                          <Check className="size-3 stroke-[3]" />
                        </div>
                      ) : (
                        <div className="size-5 rounded-full border-2 border-white/40 hover:border-white/70 bg-black/30 transition-colors" />
                      )}
                    </button>
                  )}

                  <div
                    className={`nova-msg-wrap ${
                      highlightedMessageId === msg._id ? "is-highlighted" : ""
                    }`}
                  >
                    {isSwiping && isReplyable && (
                      <span
                        className="nova-msg-swipe-hint"
                        style={{
                          opacity: swipeProgress,
                          transform: `translateY(-50%) scale(${
                            0.6 + swipeProgress * 0.5
                          })`,
                        }}
                      >
                        <span
                          className={`nova-msg-swipe-orb ${
                            swipeOffset >= SWIPE_THRESHOLD
                              ? "animate-reply-icon-pop"
                              : ""
                          }`}
                        >
                          <MessageSquareReply
                            className="size-4"
                            strokeWidth={2.4}
                          />
                        </span>
                      </span>
                    )}

                    <div
                      className="nova-msg-drag group/msg"
                      style={{
                        transform: `translateX(${swipeOffset}px)`,
                        transitionDuration: isSwiping ? "0ms" : "280ms",
                        transitionTimingFunction: isSwiping
                          ? "linear"
                          : "cubic-bezier(0.22, 1, 0.36, 1)",
                      }}
                      onTouchStart={(e) => {
                        startLongPress(msg, e);
                        handleBubbleTouchStart(msg._id, e);
                      }}
                      onTouchMove={(e) => {
                        handleBubbleTouchMove(e);
                      }}
                      onTouchEnd={() => {
                        cancelLongPress();
                        handleBubbleTouchEnd();
                      }}
                      onTouchCancel={() => {
                        cancelLongPress();
                        handleBubbleTouchEnd();
                      }}
                    >
                      {burstEmoji && (
                        <span className="nova-msg-burst">
                          <span className="nova-msg-burst__emoji animate-emoji-send-burst">
                            {burstEmoji}
                          </span>
                        </span>
                      )}

                      {msg.isDeletedForEveryone ? (
                        <div
                          className={`nova-msg ${
                            isMine ? "is-mine" : "is-theirs"
                          } opacity-75 italic select-none ${
                            sameAsNext ? "is-grouped" : ""
                          }`}
                        >
                          <div className="flex items-center gap-1.5 py-0.5 text-[12.5px] text-white/75">
                            <Ban className="size-3.5 shrink-0 text-white/45" />
                            <span>
                              {isMine
                                ? "You deleted this message"
                                : "This message was deleted"}
                            </span>
                          </div>
                          <div
                            className={`nova-msg__meta ${
                              isMine ? "is-mine" : "is-theirs"
                            }`}
                          >
                            <span>
                              {formatMessageTime(msg.deletedAt || msg.createdAt)}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div
                          onClick={(e) => handleBubbleClick(e, msg)}
                          className={`nova-msg ${
                            isMine ? "is-mine" : "is-theirs"
                          } ${isPending ? "is-pending" : ""} ${
                            isActionsOpen || isPickerOpen ? "is-active" : ""
                          } ${sameAsNext ? "is-grouped" : ""} cursor-pointer`}
                        >
                          {/* Group chat sender identification */}
                          {selectedUser?.isGroup && !isMine && !sameAsPrev && (() => {
                            const senderObj = typeof msg.senderId === "object" && msg.senderId !== null
                              ? msg.senderId
                              : selectedUser?.participants?.find(p => (p._id || p)?.toString() === msg.senderId?.toString());
                            const senderName = senderObj?.fullName || senderObj?.username || "Member";
                            const senderAvatar = senderObj?.profilePicture;
                            return (
                              <div className="flex items-center gap-1.5 mb-1.5 px-0.5 select-none">
                                {senderAvatar ? (
                                  <img
                                    src={senderAvatar}
                                    alt={senderName}
                                    className="size-4 rounded-full object-cover ring-1 ring-white/20"
                                  />
                                ) : (
                                  <div className="size-4 rounded-full bg-white/15 text-white/90 flex items-center justify-center text-[9px] font-bold">
                                    {senderName.charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <span className={`text-[11.5px] font-semibold tracking-wide ${getSenderColorClass(senderObj?._id || msg.senderId)}`}>
                                  {senderName}
                                </span>
                              </div>
                            );
                          })()}

                          {Boolean(msg.isForwarded) && (
                            <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-white/50 italic mb-1.5 select-none">
                              <Forward className="size-3 text-white/50 shrink-0" />
                              <span>Forwarded</span>
                            </div>
                          )}

                          {msg.replyTo && (msg.replyTo.message || msg.replyTo.messageId) && (
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                jumpToMessage(msg.replyTo.messageId);
                              }}
                              className={`nova-msg__reply ${
                                isMine ? "is-mine" : "is-theirs"
                              }`}
                            >
                              <span className="nova-msg__reply-label">
                                {isSameUser(msg.replyTo.senderId, user?._id)
                                  ? "You"
                                  : selectedUser?.isGroup
                                    ? (() => {
                                        const repId = (msg.replyTo.senderId?._id || msg.replyTo.senderId)?.toString();
                                        const repliedMember = selectedUser?.participants?.find(
                                          (p) => (p._id || p)?.toString() === repId
                                        );
                                        return getDisplayName(repliedMember || msg.replyTo.senderId, "Member");
                                      })()
                                    : getDisplayName(selectedUser, "User")}
                              </span>
                              <span className="nova-msg__reply-text">
                                {msg.replyTo.message ||
                                  (msg.replyTo.mediaType === "audio"
                                    ? "Voice Note"
                                    : "Attachment")}
                              </span>
                            </button>
                          )}

                          {msg.storyRef?.storyId &&
                            (msg.storyRef.isUnavailable ||
                            !msg.storyRef.image ? (
                              <div
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toast.info(
                                    "This story is no longer available."
                                  );
                                }}
                                className={`mb-2 flex items-center gap-2.5 rounded-xl p-2 pr-3 text-left border cursor-pointer select-none transition-all active:scale-98 ${
                                  isMine
                                    ? "bg-white/5 border-dashed border-white/20 text-white/80 hover:bg-white/10"
                                    : "bg-black/20 border-dashed border-white/15 text-white/80 hover:bg-black/30"
                                }`}
                              >
                                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/50">
                                  <ImageOff
                                    className="size-4"
                                    strokeWidth={2}
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] font-semibold text-white/90 flex items-center gap-1.5">
                                    <span className="size-1.5 rounded-full bg-white/40" />
                                    Story unavailable
                                  </p>
                                  <p className="truncate text-[10px] text-white/50">
                                    No longer available
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handleOpenStory(msg.storyRef.storyId);
                                }}
                                className={`mb-2 flex items-center gap-2.5 rounded-xl p-1.5 pr-3 text-left transition-all active:scale-98 group cursor-pointer border ${
                                  isMine
                                    ? "bg-white/10 hover:bg-white/20 border-white/20 text-white"
                                    : "bg-black/25 hover:bg-black/35 border-white/10 text-white"
                                }`}
                              >
                                <div className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-black/40 ring-1 ring-white/15">
                                  {msg.storyRef.mediaType === "video" ? (
                                    <video
                                      src={msg.storyRef.image}
                                      className="h-full w-full object-cover"
                                      muted
                                      playsInline
                                    />
                                  ) : (
                                    <img
                                      src={msg.storyRef.image}
                                      alt="Story"
                                      className="h-full w-full object-cover"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/95">
                                    <span className="size-1.5 rounded-full bg-gradient-to-r from-pink-500 to-amber-500" />
                                    <span>Story reply</span>
                                  </div>
                                  <p className="truncate text-[10.5px] text-white/70">
                                    Tap to view story
                                  </p>
                                </div>
                              </button>
                            ))}

                          {/* ═══ Media in chat: Image ═══ */}
                          {msg.mediaType === "image" && msg.mediaUrl && (
                            <div
                              className="rounded-2xl overflow-hidden mb-2 cursor-pointer max-w-sm group relative ring-1 ring-white/10 bg-black/40"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxMedia({
                                  type: "image",
                                  url: msg.mediaUrl,
                                  caption: msg.message,
                                  message: msg,
                                });
                              }}
                            >
                              <img
                                src={msg.mediaUrl}
                                alt="Shared photo"
                                className="w-full max-h-72 object-cover rounded-2xl transition-transform duration-200 group-hover:scale-[1.01]"
                                loading="eager"
                                onLoad={() => {
                                  if (!isInitialScrollDoneRef.current || isNearBottom()) {
                                    scrollToBottom(false);
                                  }
                                }}
                              />
                              {msg.status === "sending" && (
                                <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-white">
                                  <Loader2 className="size-6 animate-spin text-[var(--primary)]" />
                                  <span className="text-[11px] font-semibold tracking-wide">
                                    Sending photo…
                                  </span>
                                </div>
                              )}
                              <div className="absolute bottom-2 right-2 bg-black/60 backdrop-blur-sm text-white/90 p-1.5 rounded-full opacity-80 hover:opacity-100 transition-opacity">
                                <Maximize2 className="size-3.5" />
                              </div>
                            </div>
                          )}

                          {/* ═══ Media in chat: Video ═══ */}
                          {msg.mediaType === "video" && msg.mediaUrl && (
                            <div
                              className="rounded-xl overflow-hidden mb-2 max-w-sm relative bg-black/50"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <video
                                src={msg.mediaUrl}
                                controls
                                playsInline
                                className="w-full max-h-72 rounded-xl object-contain bg-black"
                              />
                            </div>
                          )}

                          {/* ═══ Media in chat: Voice Note (Audio) ═══ */}
                          {msg.mediaType === "audio" && msg.mediaUrl && (
                            <VoiceNoteBubble
                              mediaUrl={msg.mediaUrl}
                              duration={msg.audioDuration}
                              isMine={isMine}
                            />
                          )}

                          {/* Message text / In-Chat Rich Post or Pulse Preview */}
                          {(() => {
                            const sharedPostId = extractPostId(msg.message);
                            if (sharedPostId) {
                              const companionText = (msg.message || "")
                                .replace(/(?:https?:\/\/[^\s]+)?\/post\/[a-f0-9]{24}[^\s]*/gi, "")
                                .trim();
                              return (
                                <>
                                  {companionText && (
                                    <p className="nova-msg__text mb-2">
                                      {renderHighlightedText(companionText, searchQuery)}
                                    </p>
                                  )}
                                  <InChatPostCard postId={sharedPostId} isMine={isMine} />
                                </>
                              );
                            }
                            const sharedPulseId = extractPulseId(msg.message);
                            if (sharedPulseId) {
                              const companionText = (msg.message || "")
                                .replace(/Check out this Pulse:\s*/i, "")
                                .replace(/(?:https?:\/\/[^\s]+)?\/pulse\/[a-f0-9]{24}[^\s]*/gi, "")
                                .trim();
                              return (
                                <>
                                  {companionText && (
                                    <p className="nova-msg__text mb-2">
                                      {renderHighlightedText(companionText, searchQuery)}
                                    </p>
                                  )}
                                  <InChatPulseCard pulseId={sharedPulseId} isMine={isMine} />
                                </>
                              );
                            }
                            if (msg.message) {
                              // If this is a voice note and message is just the fallback, don't show duplicate text
                              if (
                                msg.mediaType === "audio" &&
                                (msg.message === "🎤 Voice message" || !msg.message.trim())
                              ) {
                                return null;
                              }
                              const previewUrl =
                                msg.mediaType === "image" ||
                                msg.mediaType === "video" ||
                                msg.mediaType === "audio"
                                  ? null
                                  : extractFirstUrl(msg.message);
                              return (
                                <>
                                  <p className="nova-msg__text">
                                    {renderHighlightedText(msg.message, searchQuery)}
                                  </p>
                                  {previewUrl && (
                                    <LinkPreviewCard
                                      url={previewUrl}
                                      variant="chat"
                                      isMine={isMine}
                                    />
                                  )}
                                </>
                              );
                            }
                            return null;
                          })()}

                          <div
                            className={`nova-msg__meta ${
                              isMine ? "is-mine" : "is-theirs"
                            }`}
                          >
                            <span>{formatMessageTime(msg.createdAt)}</span>
                            {Boolean(msg.expiresAt) && (
                              <Timer
                                className="size-2.5 text-amber-400/90 shrink-0 inline ml-0.5"
                                title="Disappearing message"
                              />
                            )}
                            {Boolean(msg.starredBy?.some((id) => isSameUser(id, user?._id))) && (
                              <Star className="size-3 fill-amber-400 text-amber-400 shrink-0 inline ml-0.5" />
                            )}
                            {isMine && (
                              <MessageStatus status={msg.status || "sent"} />
                            )}
                            {isReplyable && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActionsFor(msg);
                                }}
                                className="opacity-0 group-hover/msg:opacity-100 transition-opacity p-0.5 rounded-full text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
                                title="Message options"
                              >
                                <AnimatedIcon icon={EllipsisVerticalIcon} size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {grouped.length > 0 && (
                        <div
                          className={`nova-msg__pills ${
                            isMine ? "is-mine" : "is-theirs"
                          }`}
                        >
                          {grouped.map(([emoji, count]) => {
                            const isMineReaction = msg.reactions?.some(
                              (r) =>
                                r.emoji === emoji &&
                                isSameUser(r.userId, user?._id)
                            );
                            const reactors = (msg.reactions || [])
                              .filter((r) => r.emoji === emoji)
                              .map((r) => {
                                const uid = (r.userId?._id || r.userId)?.toString();
                                if (uid === user?._id?.toString()) return "You";
                                if (typeof r.userId === "object" && r.userId?.fullName) {
                                  return getDisplayName(r.userId);
                                }
                                if (selectedUser?.participants) {
                                  const p = selectedUser.participants.find(
                                    (m) => (m?._id || m)?.toString() === uid
                                  );
                                  if (p) return getDisplayName(p);
                                }
                                return "Member";
                              });
                            const tooltipText = reactors.join(", ");

                            return (
                              <button
                                key={emoji}
                                type="button"
                                title={`${tooltipText} (${emoji})`}
                                disabled={Boolean(reactingMessageId)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setReactionDetailsFor({
                                    message: msg,
                                    selectedEmoji: emoji,
                                  });
                                }}
                                className={`nova-reaction-pill group/pill cursor-pointer ${
                                  isMineReaction ? "is-mine" : ""
                                }`}
                              >
                                <span className="emoji-glyph-sm">{emoji}</span>
                                {count > 1 && (
                                  <span className="nova-reaction-pill__count">
                                    {count}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {isTyping && (
          <div className="nova-typing animate-fade-in">
            <div className="nova-typing__bubble">
              <span className="nova-typing__dots">
                <span
                  className="nova-typing__dot"
                  style={{ animationDelay: "0ms" }}
                />
                <span
                  className="nova-typing__dot"
                  style={{ animationDelay: "160ms" }}
                />
                <span
                  className="nova-typing__dot"
                  style={{ animationDelay: "320ms" }}
                />
              </span>
              <span className="nova-typing__text">
                {typingText || (selectedUser?.isGroup ? "Someone is typing…" : `${getFirstName(selectedUser)} is typing…`)}
              </span>
            </div>
          </div>
        )}
        <div ref={bottomSentinelRef} className="h-0 w-full shrink-0" />
        </div>
      </div>

      {/* ═══ WhatsApp / Telegram Floating Scroll-To-Bottom Button ═══ */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={() => {
            scrollToBottom(true);
            setUnreadWhileScrolled(0);
          }}
          className="absolute bottom-5 right-5 z-30 size-10 rounded-full bg-[#1b1c24]/90 hover:bg-[#252733] active:scale-95 text-white/90 hover:text-white border border-white/20 shadow-2xl backdrop-blur-xl flex items-center justify-center transition-all cursor-pointer group animate-in zoom-in-75 duration-150"
          title="Scroll to latest messages"
        >
          <ChevronDown className="size-5 group-hover:translate-y-0.5 transition-transform" />
          {unreadWhileScrolled > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[var(--primary)] text-[10.5px] font-bold text-white shadow-lg flex items-center justify-center animate-bounce">
              {unreadWhileScrolled}
            </span>
          )}
        </button>
      )}

      {/* WHATSAPP-STYLE FLOATING MESSAGE CONTEXT POPOVER */}
      {actionsFor && (
        <WhatsAppMessagePopover
          anchorEl={
            actionsAnchorEl ||
            document.getElementById(`message-${actionsFor._id}`)
          }
          message={actionsFor}
          currentUser={user}
          isPinned={pinnedMessage?._id?.toString() === actionsFor._id?.toString()}
          onReply={(m) => triggerReply(m)}
          onReact={(emoji) => handleReaction(actionsFor, emoji)}
          onToggleStar={(m) => handleToggleStar(m)}
          onTogglePin={(m) => handleTogglePin(m)}
          onForward={(m) => onForwardSingleMessage?.(m)}
          onToggleSelect={(id) => onToggleSelectMessage?.(id)}
          onOpenPicker={() => {
            const el =
              actionsAnchorEl ||
              document.getElementById(`message-${actionsFor._id}`);
            setOpenPickerFor(actionsFor._id);
            setAnchorEl(el || document.body);
          }}
          onDelete={(m) => setDeleteTargetMessage(m)}
          onViewMedia={() => {
            if (actionsFor.mediaUrl) {
              setLightboxMedia({
                type: actionsFor.mediaType || "image",
                url: actionsFor.mediaUrl,
                caption: actionsFor.message,
                message: actionsFor,
              });
            }
          }}
          onClose={() => {
            setActionsFor(null);
            setActionsAnchorEl(null);
          }}
        />
      )}

      {/* WHATSAPP-STYLE REACTION DETAILS MODAL (WHO REACTED IN GROUP / CHAT) */}
      {reactionDetailsFor && (
        <ReactionDetailsModal
          isOpen={Boolean(reactionDetailsFor)}
          onClose={() => setReactionDetailsFor(null)}
          message={reactionDetailsFor.message}
          initialEmoji={reactionDetailsFor.selectedEmoji}
          currentUser={user}
          selectedUser={selectedUser}
          onToggleReaction={(emoji) => {
            if (reactionDetailsFor?.message) {
              handleReaction(reactionDetailsFor.message, emoji);
            }
          }}
        />
      )}

      {openPickerFor && anchorEl && (
        <EmojiPicker
          anchorEl={anchorEl}
          disabled={Boolean(reactingMessageId)}
          defaultExpanded={isTouch}
          onPick={(emoji) => {
            const msg = messages.find((m) => m._id === openPickerFor);
            if (!msg) return;
            handleReaction(msg, emoji);
          }}
          onClose={() => {
            setOpenPickerFor(null);
            setAnchorEl(null);
          }}
        />
      )}

      {activeStoryViewer && (
        <StoryViewer
          stories={activeStoryViewer.stories}
          initialUserIndex={activeStoryViewer.userIndex}
          initialItemIndex={activeStoryViewer.itemIndex}
          onClose={() => setActiveStoryViewer(null)}
        />
      )}

      {/* ═══ Media Lightbox Modal ═══ */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-[10000] flex flex-col items-center justify-center bg-black/90 backdrop-blur-md p-4 animate-in fade-in duration-200 select-none"
          onClick={() => setLightboxMedia(null)}
        >
          <div className="absolute top-4 right-4 flex items-center gap-3 z-10">
            {lightboxMedia.message && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDeleteTargetMessage(lightboxMedia.message);
                  setLightboxMedia(null);
                }}
                className="p-2.5 rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-400 transition-colors cursor-pointer"
                title="Delete message"
              >
                <Trash2 className="size-5" />
              </button>
            )}
            <a
              href={lightboxMedia.url}
              target="_blank"
              rel="noopener noreferrer"
              download
              onClick={(e) => e.stopPropagation()}
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Download"
            >
              <Download className="size-5" />
            </a>
            <button
              type="button"
              onClick={() => setLightboxMedia(null)}
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Close"
            >
              <X className="size-5" />
            </button>
          </div>

          <div
            className="max-w-4xl max-h-[85dvh] flex flex-col items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {lightboxMedia.type === "image" ? (
              <img
                src={lightboxMedia.url}
                alt="Full size media"
                className="max-h-[80dvh] max-w-full rounded-2xl object-contain shadow-2xl"
              />
            ) : (
              <video
                src={lightboxMedia.url}
                controls
                autoPlay
                className="max-h-[80dvh] max-w-full rounded-2xl object-contain shadow-2xl"
              />
            )}
            {lightboxMedia.caption && (
              <p className="mt-3 text-sm text-white/90 bg-black/50 px-4 py-1.5 rounded-full backdrop-blur-sm text-center max-w-md">
                {lightboxMedia.caption}
              </p>
            )}
          </div>
        </div>
      )}

      {/* WHATSAPP-STYLE DELETE MESSAGE MODAL */}
      {deleteTargetMessage && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => {
            if (!deletingMessage) setDeleteTargetMessage(null);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-full bg-red-500/15 text-red-500 shrink-0">
                <Trash2 className="size-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Delete message?
                </h3>
                <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                  {isSameUser(deleteTargetMessage.senderId, user?._id)
                    ? "Delete for everyone will replace it with a deleted message notice for both of you."
                    : "Delete for me will remove this message from your chat."}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              {isSameUser(deleteTargetMessage.senderId, user?._id) && (
                <button
                  type="button"
                  disabled={deletingMessage}
                  onClick={() => handleDeleteMessage("everyone")}
                  className="w-full rounded-xl bg-red-600 hover:bg-red-700 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer active:scale-98 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  Delete for everyone
                </button>
              )}
              <button
                type="button"
                disabled={deletingMessage}
                onClick={() => handleDeleteMessage("me")}
                className="w-full rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] py-2.5 text-xs font-semibold text-[var(--foreground)] transition-colors cursor-pointer active:scale-98"
              >
                Delete for me
              </button>
              <button
                type="button"
                disabled={deletingMessage}
                onClick={() => setDeleteTargetMessage(null)}
                className="w-full rounded-xl py-2 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Messages;
