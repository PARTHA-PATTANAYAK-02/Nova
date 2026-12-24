import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  BarChart2,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  Repeat2,
  Zap,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { apiUrl } from "@/lib/api";
import { fmtCount, getDisplayName } from "@/lib/utils";
import { PULSE_TOPIC_LABELS } from "@/components/pulse/pulseConstants";

const pulseCache = new Map();

const InChatPulseCard = ({ pulseId, isMine }) => {
  const navigate = useNavigate();
  const [pulse, setPulse] = useState(() => pulseCache.get(pulseId) || null);
  const [loading, setLoading] = useState(() => !pulseCache.has(pulseId));
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!pulseId) return undefined;
    if (pulseCache.has(pulseId)) {
      setPulse(pulseCache.get(pulseId));
      setLoading(false);
      return undefined;
    }

    let active = true;
    setLoading(true);
    setError(false);

    axios
      .get(apiUrl(`/api/v1/pulse/${pulseId}`), { withCredentials: true })
      .then((res) => {
        if (!active) return;
        if (res.data?.success && res.data.pulse) {
          pulseCache.set(pulseId, res.data.pulse);
          setPulse(res.data.pulse);
        } else {
          setError(true);
        }
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pulseId]);

  const handleOpen = (e) => {
    e.stopPropagation();
    navigate(`/pulse/${pulseId}`);
  };

  if (loading) {
    return (
      <div
        className={`w-64 sm:w-72 rounded-2xl p-3 border mb-1 select-none animate-pulse ${
          isMine
            ? "bg-white/10 border-white/20 text-white"
            : "bg-black/30 border-white/10 text-white"
        }`}
      >
        <div className="flex items-center gap-2 mb-2">
          <div className="size-7 rounded-full bg-white/20" />
          <div className="h-3 w-28 rounded bg-white/20" />
        </div>
        <div className="h-3 w-full rounded bg-white/15 mb-1.5" />
        <div className="h-3 w-2/3 rounded bg-white/15 flex items-center justify-end">
          <Loader2 className="size-3.5 animate-spin text-white/40" />
        </div>
      </div>
    );
  }

  if (error || !pulse) {
    return (
      <div
        className={`w-60 sm:w-64 rounded-2xl p-2.5 border mb-1 flex items-center gap-2.5 select-none ${
          isMine
            ? "bg-white/5 border-dashed border-white/20 text-white/75"
            : "bg-black/20 border-dashed border-white/15 text-white/75"
        }`}
      >
        <div className="size-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
          <Zap className="size-4 text-[var(--primary)]" />
        </div>
        <div className="min-w-0">
          <p className="text-[12px] font-semibold leading-tight">
            Pulse unavailable
          </p>
          <p className="text-[10.5px] opacity-70 truncate">
            This Pulse may have been deleted.
          </p>
        </div>
      </div>
    );
  }

  const author = pulse.author || {};
  const topicLabel = PULSE_TOPIC_LABELS[pulse.topic] || "General";
  const pollTotal =
    pulse.type === "poll" && Array.isArray(pulse.poll?.options)
      ? pulse.poll.options.reduce((sum, o) => sum + (o.votes?.length || 0), 0)
      : 0;

  return (
    <button
      type="button"
      onClick={handleOpen}
      className={`w-64 sm:w-72 text-left rounded-2xl p-3 border mb-1 transition-all cursor-pointer group ${
        isMine
          ? "bg-black/20 hover:bg-black/30 border-white/20 text-white"
          : "bg-[var(--surface-2)]/90 hover:bg-[var(--surface-2)] border-[var(--primary)]/30 text-[var(--foreground)]"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <Avatar className="size-7 ring-1 ring-white/15 shrink-0">
            <AvatarImage src={author.profilePicture} />
            <AvatarFallback className="text-[10px] font-bold">
              {getDisplayName(author, "U").charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold truncate leading-tight">
              {getDisplayName(author, "User")}
            </p>
            <p
              className={`text-[10px] truncate ${
                isMine ? "text-white/70" : "text-[var(--muted-foreground)]"
              }`}
            >
              #{topicLabel} · Pulse
            </p>
          </div>
        </div>
        <span
          className={`size-6 rounded-lg flex items-center justify-center shrink-0 ${
            isMine
              ? "bg-white/15 text-white"
              : "bg-[var(--primary)]/15 text-[var(--primary)]"
          }`}
        >
          <Zap className="size-3.5" />
        </span>
      </div>

      {pulse.title && (
        <p className="text-[12.5px] font-bold leading-snug line-clamp-2 mb-1">
          {pulse.title}
        </p>
      )}

      {pulse.content && (
        <p
          className={`text-[12px] leading-relaxed line-clamp-3 ${
            isMine ? "text-white/90" : "text-[var(--foreground)]/90"
          }`}
        >
          {pulse.content}
        </p>
      )}

      {pulse.type === "poll" && pulse.poll?.question && (
        <div
          className={`mt-1.5 rounded-xl px-2.5 py-2 border text-[11.5px] space-y-1 ${
            isMine
              ? "bg-white/10 border-white/15"
              : "bg-[var(--surface)]/70 border-[var(--border)]/60"
          }`}
        >
          <p className="font-semibold line-clamp-2 flex items-start gap-1.5">
            <BarChart2 className="size-3.5 shrink-0 mt-0.5 text-amber-400" />
            <span>{pulse.poll.question}</span>
          </p>
          <p
            className={`text-[10px] ${
              isMine ? "text-white/70" : "text-[var(--muted-foreground)]"
            }`}
          >
            {pulse.poll.options?.length || 0} options · {pollTotal}{" "}
            {pollTotal === 1 ? "vote" : "votes"}
          </p>
        </div>
      )}

      <div
        className={`flex items-center justify-between pt-2 mt-2 border-t text-[10.5px] font-medium ${
          isMine
            ? "border-white/15 text-white/75"
            : "border-[var(--border)]/50 text-[var(--muted-foreground)]"
        }`}
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Heart className="size-3" />
            {fmtCount(pulse.likes?.length || 0)}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="size-3" />
            {fmtCount(pulse.replyCount || 0)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Repeat2 className="size-3" />
            {fmtCount(pulse.reposts?.length || 0)}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 font-semibold group-hover:underline">
          Open
          <ExternalLink className="size-2.5" />
        </span>
      </div>
    </button>
  );
};

export default InChatPulseCard;
