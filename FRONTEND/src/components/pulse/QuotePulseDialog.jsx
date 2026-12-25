import React, { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import { BarChart2, Loader2, Quote, Zap } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import MentionAutocomplete, {
  useMentionAutocomplete,
} from "@/components/common/MentionAutocomplete";
import { apiUrl } from "@/lib/api";
import { getDisplayName, getErrorMessage } from "@/lib/utils";
import {
  formatShortTime,
  PULSE_TOPIC_LABELS,
} from "@/components/pulse/pulseConstants";

const MAX_QUOTE_LEN = 500;

const QuotePulseDialog = ({ open, onOpenChange, targetPulse, onCreated }) => {
  const { user } = useSelector((s) => s.auth);
  const inputRef = useRef(null);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // If quoting a Quote Pulse, flatten to the root original Pulse (matches backend)
  const rootPulse = targetPulse?.quotedPulse || targetPulse;
  const rootAuthor = rootPulse?.author || {};
  const topicLabel = PULSE_TOPIC_LABELS[rootPulse?.topic] || "General";

  useEffect(() => {
    if (!open) {
      setContent("");
      return undefined;
    }
    const t = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(t);
  }, [open]);

  const mention = useMentionAutocomplete({
    value: content,
    onChange: (next) => setContent(next.slice(0, MAX_QUOTE_LEN)),
    inputRef,
    allowHashtags: true,
    disabled: submitting,
  });

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) {
      toast.error("Add your thought to quote this Pulse.");
      return;
    }
    if (!rootPulse?._id || submitting) return;

    setSubmitting(true);
    try {
      const res = await axios.post(
        apiUrl("/api/v1/pulse"),
        {
          type: "thought",
          content: trimmed,
          topic: rootPulse.topic || "general",
          quotedPulseId: rootPulse._id,
        },
        { withCredentials: true }
      );
      if (res.data?.success && res.data.pulse) {
        toast.success("Quote Pulse posted!");
        onCreated?.(res.data.pulse);
        setContent("");
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to post quote."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-4 sm:p-5 gap-3 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--foreground)]">
            <span className="size-7 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
              <Quote className="size-4" />
            </span>
            Quote Pulse
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative flex items-start gap-2.5">
            <Avatar className="size-9 shrink-0 ring-1 ring-[var(--border)] mt-0.5">
              <AvatarImage src={user?.profilePicture} />
              <AvatarFallback className="text-xs font-semibold">
                {getDisplayName(user, "U").charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>

            <div className="relative flex-1 min-w-0">
              <textarea
                ref={inputRef}
                value={content}
                rows={3}
                maxLength={MAX_QUOTE_LEN}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Add your perspective… (@mention, #tag)"
                className="w-full px-3 py-2 rounded-2xl bg-[var(--surface-2)]/75 border border-[var(--border)]/70 text-[14px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none focus:border-[var(--primary)]/60 resize-none focus-visible:!shadow-none"
                {...mention.bindHandlers}
              />
              <MentionAutocomplete state={mention} placement="bottom" />
            </div>
          </div>

          {/* Embedded Quoted Pulse Preview */}
          {rootPulse && (
            <div className="ml-0 sm:ml-11 rounded-2xl border border-[var(--border)]/75 bg-[var(--surface-2)]/45 p-3 space-y-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <Avatar className="size-5 shrink-0 ring-1 ring-[var(--border)]">
                  <AvatarImage src={rootAuthor.profilePicture} />
                  <AvatarFallback className="text-[9px] font-bold">
                    {getDisplayName(rootAuthor, "U").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="text-xs font-semibold text-[var(--foreground)] truncate">
                  {getDisplayName(rootAuthor, "User")}
                </span>
                {rootAuthor.username && (
                  <span className="text-[11px] text-[var(--muted-foreground)] truncate">
                    @{rootAuthor.username}
                  </span>
                )}
                <span className="text-[10.5px] text-[var(--muted-foreground)]/75 shrink-0">
                  · {formatShortTime(rootPulse.createdAt)}
                </span>
              </div>

              {rootPulse.title && (
                <p className="text-xs font-bold text-[var(--foreground)] line-clamp-1">
                  {rootPulse.title}
                </p>
              )}

              {rootPulse.content && (
                <p className="text-xs text-[var(--foreground)]/85 leading-relaxed line-clamp-3 whitespace-pre-wrap break-words">
                  {rootPulse.content}
                </p>
              )}

              {rootPulse.type === "poll" && rootPulse.poll?.question && (
                <p className="text-xs font-semibold text-[var(--foreground)]/90 flex items-center gap-1.5">
                  <BarChart2 className="size-3.5 text-amber-400 shrink-0" />
                  <span className="line-clamp-2">{rootPulse.poll.question}</span>
                </p>
              )}

              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--primary)]">
                <Zap className="size-2.5" />
                <span>#{topicLabel}</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-medium tabular-nums text-[var(--muted-foreground)]">
              {content.length}/{MAX_QUOTE_LEN}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!content.trim() || submitting}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-grad-btn text-white text-xs font-semibold cursor-pointer hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
              >
                {submitting && <Loader2 className="size-3.5 animate-spin" />}
                <span>Post Quote</span>
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default QuotePulseDialog;
