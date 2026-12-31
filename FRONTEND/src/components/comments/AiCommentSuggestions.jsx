import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api";
import { SparklesIcon, RefreshCwIcon, CheckIcon } from "@animateicons/react/lucide";
import AnimatedIcon from "@/components/common/AnimatedIcon";
import { ArrowUpRight, Sparkles, X } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";

const VIBE_STYLES = {
  appreciative: {
    pill: "bg-rose-500/12 text-rose-400 border-rose-500/25",
    hover: "hover:border-rose-500/35",
  },
  witty: {
    pill: "bg-amber-500/12 text-amber-400 border-amber-500/25",
    hover: "hover:border-amber-500/35",
  },
  curious: {
    pill: "bg-cyan-500/12 text-cyan-400 border-cyan-500/25",
    hover: "hover:border-cyan-500/35",
  },
  default: {
    pill: "bg-pink-500/12 text-pink-400 border-pink-500/25",
    hover: "hover:border-pink-500/35",
  },
};

const getVibeStyle = (vibe = "") =>
  VIBE_STYLES[String(vibe).trim().toLowerCase()] || VIBE_STYLES.default;

const cleanReplyText = (raw = "") =>
  String(raw || "")
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .trim();

const useIsMobileSheet = () => {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  return isMobile;
};

/**
 * AiCommentSuggestions - AI Smart Comment Assistant for Nova
 * - Desktop: Crisp popover cleanly aligned with the right edge of the comment bar
 * - Mobile: Full-width centered bottom sheet (never skewed off to the left!)
 * - Smarter Gemini response handling: deduplication, quote cleanup, refresh exclusion, abort guard
 */
const AiCommentSuggestions = ({
  post,
  onSelectComment,
  className = "",
  compact = false,
}) => {
  const isMobile = useIsMobileSheet();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isFallback, setIsFallback] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(null);

  const iconRef = useRef(null);
  const postKeyRef = useRef(post?._id || "");
  const requestSeqRef = useRef(0);
  const abortRef = useRef(null);
  const historyRef = useRef([]);

  // Reset cached suggestions whenever the component moves to a different post
  useEffect(() => {
    const nextKey = post?._id || "";
    if (postKeyRef.current !== nextKey) {
      postKeyRef.current = nextKey;
      abortRef.current?.abort();
      setSuggestions([]);
      setErrorMsg("");
      setIsFallback(false);
      setSelectedIdx(null);
      historyRef.current = [];
    }
  }, [post?._id]);

  // Cancel any in-flight request on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const fetchAiComments = async ({ isRefresh = false } = {}) => {
    if (!post?._id && !post?.caption) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    try {
      setLoading(true);
      setErrorMsg("");
      setSelectedIdx(null);
      iconRef.current?.startAnimation?.();

      const excludeComments = isRefresh ? historyRef.current.slice(-6) : [];

      const res = await axios.post(
        apiUrl("/api/v1/post/ai-comments"),
        {
          postId: post?._id,
          caption: post?.caption || "",
          authorUsername: post?.author?.username || "",
          excludeComments,
        },
        {
          withCredentials: true,
          signal: controller.signal,
          timeout: 18000,
        }
      );

      if (seq !== requestSeqRef.current) return;

      const rawList = Array.isArray(res.data?.comments) ? res.data.comments : [];
      const seen = new Set();
      const cleaned = [];

      for (const entry of rawList) {
        const text = cleanReplyText(typeof entry === "string" ? entry : entry?.text);
        const key = text.toLowerCase();
        if (!text || seen.has(key)) continue;
        seen.add(key);
        cleaned.push({
          text,
          vibe: entry?.vibe || "Reply",
          emoji: entry?.emoji || "✨",
        });
      }

      if (res.data?.success && cleaned.length > 0) {
        setSuggestions(cleaned);
        setIsFallback(Boolean(res.data?.fallback));
        historyRef.current = [
          ...historyRef.current.slice(-6),
          ...cleaned.map((c) => c.text),
        ].slice(-9);
      } else {
        setErrorMsg("Couldn't generate replies right now.");
      }
    } catch (err) {
      if (axios.isCancel?.(err) || err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
        return;
      }
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(
        err?.response?.data?.message || "Couldn't reach Nova AI. Tap retry."
      );
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  };

  const handleOpenChange = (nextOpen) => {
    setOpen(nextOpen);
    if (nextOpen && suggestions.length === 0 && !loading) {
      fetchAiComments({ isRefresh: false });
    }
  };

  const handleSelect = (item, idx) => {
    setSelectedIdx(idx);
    if (onSelectComment) {
      onSelectComment(item.text);
    }
    toast.success("Reply added to comment box", { duration: 1400 });
    window.setTimeout(() => {
      setOpen(false);
      setSelectedIdx(null);
    }, 180);
  };

  const triggerButton = (
    <button
      type="button"
      title="AI Smart Replies"
      aria-label="Generate AI comments"
      onClick={isMobile ? () => handleOpenChange(true) : undefined}
      className={`
        relative group flex items-center justify-center transition-all duration-200 outline-none cursor-pointer
        ${
          compact
            ? "size-7 rounded-lg text-pink-400 hover:text-pink-300 hover:bg-pink-500/15 active:scale-95"
            : "size-8 rounded-full text-pink-400 hover:text-pink-300 hover:bg-gradient-to-r hover:from-purple-500/20 hover:to-pink-500/20 border border-transparent hover:border-pink-500/30 active:scale-90"
        }
      `}
    >
      <AnimatedIcon
        ref={iconRef}
        icon={SparklesIcon}
        size={compact ? 15 : 17}
        strokeWidth={2.2}
        className="text-pink-400 group-hover:scale-110 transition-transform drop-shadow-[0_0_8px_rgba(244,114,182,0.4)]"
      />
      <span className="sr-only">AI Smart Comments</span>
    </button>
  );

  const panelBody = (
    <div className="select-none">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[var(--border)]/60">
        <div className="flex items-center gap-2 min-w-0">
          <span className="size-7 rounded-xl bg-gradient-to-br from-purple-500/20 via-pink-500/20 to-amber-500/15 border border-pink-500/25 flex items-center justify-center text-pink-400 shrink-0">
            <Sparkles className="size-3.5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-bold text-[var(--foreground)] tracking-tight leading-none">
                AI Replies
              </span>
              {!loading && suggestions.length > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide border ${
                    isFallback
                      ? "bg-[var(--surface-2)] text-[var(--muted-foreground)] border-[var(--border)]"
                      : "bg-pink-500/12 text-pink-400 border-pink-500/25"
                  }`}
                >
                  {isFallback ? "Quick" : "Smart"}
                </span>
              )}
            </div>
            <p className="text-[10.5px] text-[var(--muted-foreground)] truncate mt-0.5 leading-none">
              Tap a reply to drop it in
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => fetchAiComments({ isRefresh: true })}
            disabled={loading}
            title="Generate fresh replies"
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-xl text-[11px] font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--foreground)]/85 border border-[var(--border)]/70 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
          >
            <AnimatedIcon
              icon={RefreshCwIcon}
              size={12}
              className={loading ? "animate-spin text-pink-400" : ""}
            />
            <span>New</span>
          </button>

          {isMobile && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI replies"
              className="size-7 rounded-xl flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="space-y-2 py-0.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="p-2.5 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)]/45 animate-pulse space-y-1.5"
            >
              <div className="h-3 w-16 rounded-full bg-[var(--surface-3)]" />
              <div className="h-3.5 w-full rounded bg-[var(--surface-3)]/80" />
            </div>
          ))}
        </div>
      ) : errorMsg ? (
        <div className="py-5 px-3 text-center rounded-2xl bg-rose-500/8 border border-rose-500/20 space-y-2">
          <p className="text-xs font-medium text-rose-400">{errorMsg}</p>
          <button
            type="button"
            onClick={() => fetchAiComments({ isRefresh: false })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[11px] font-semibold text-[var(--foreground)] hover:bg-[var(--surface-2)] active:scale-95 transition-all cursor-pointer"
          >
            <AnimatedIcon icon={RefreshCwIcon} size={11} />
            Try again
          </button>
        </div>
      ) : suggestions.length === 0 ? (
        <div className="py-6 text-center text-xs text-[var(--muted-foreground)]">
          <button
            type="button"
            onClick={() => fetchAiComments({ isRefresh: false })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-grad-btn text-white text-xs font-semibold shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            <Sparkles className="size-3.5" />
            Generate replies
          </button>
        </div>
      ) : (
        <div className="space-y-2 max-h-[46dvh] sm:max-h-64 overflow-y-auto scroll-hide">
          {suggestions.map((item, idx) => {
            const isSelected = selectedIdx === idx;
            const vibeStyle = getVibeStyle(item.vibe);
            return (
              <button
                key={`${idx}-${item.text.slice(0, 12)}`}
                type="button"
                onClick={() => handleSelect(item, idx)}
                className={`
                  w-full p-2.5 sm:p-3 rounded-2xl text-left transition-all duration-150 cursor-pointer group
                  flex items-start gap-2.5 border active:scale-[0.985]
                  ${
                    isSelected
                      ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--foreground)]"
                      : `bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] border-[var(--border)]/65 ${vibeStyle.hover}`
                  }
                `}
              >
                <span className="shrink-0 size-7 rounded-xl bg-[var(--surface)]/85 border border-[var(--border)]/60 flex items-center justify-center text-sm mt-0.5" aria-hidden>
                  {item.emoji || "✨"}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wider border leading-none ${vibeStyle.pill}`}
                    >
                      {item.vibe || "Reply"}
                    </span>
                    {isSelected ? (
                      <AnimatedIcon icon={CheckIcon} size={13} className="text-[var(--primary)] shrink-0" />
                    ) : (
                      <ArrowUpRight className="size-3.5 text-[var(--muted-foreground)]/60 group-hover:text-[var(--foreground)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                    )}
                  </div>
                  <p className="text-[12.5px] leading-snug text-[var(--foreground)] break-words">
                    {item.text}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  if (isMobile) {
    return (
      <div className={`relative inline-flex items-center ${className}`}>
        {triggerButton}
        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogContent
            showCloseButton={false}
            className="max-w-md p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] !gap-0 rounded-t-3xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl !z-[10000]"
          >
            <DialogTitle className="sr-only">AI Smart Replies</DialogTitle>
            {panelBody}
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
        <PopoverContent
          side="top"
          align="end"
          alignOffset={-52}
          sideOffset={10}
          collisionPadding={16}
          className="
            w-[320px] p-3.5 rounded-2xl
            bg-[var(--surface)]/95 backdrop-blur-xl
            border border-[var(--border)]
            shadow-2xl shadow-black/45 z-[9999]
          "
        >
          {panelBody}
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default AiCommentSuggestions;
