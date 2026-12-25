import React, { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import {
  BarChart2,
  Check,
  ChevronDown,
  Feather,
  Globe,
  Loader2,
  MessageSquareText,
  Plus,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import MentionAutocomplete, {
  useMentionAutocomplete,
} from "@/components/common/MentionAutocomplete";
import VoiceDictationButton from "@/components/common/VoiceDictationButton";
import { apiUrl } from "@/lib/api";
import { getDisplayName, getErrorMessage } from "@/lib/utils";
import {
  POLL_DURATIONS,
  PULSE_MODES,
  PULSE_TOPIC_LABELS,
  PULSE_TOPICS,
} from "@/components/pulse/pulseConstants";

const MODE_ICONS = {
  thought: Feather,
  discussion: MessageSquareText,
  poll: BarChart2,
};

const PulseComposer = ({ onCreated, defaultTopic = "general" }) => {
  const { user } = useSelector((s) => s.auth);
  const inputRef = useRef(null);

  const [mode, setMode] = useState("thought");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [topic, setTopic] = useState(
    defaultTopic && defaultTopic !== "all" ? defaultTopic : "general"
  );

  // Sync composer topic when user switches active topic filter on PulsePage
  useEffect(() => {
    if (defaultTopic && defaultTopic !== "all") {
      setTopic(defaultTopic);
    }
  }, [defaultTopic]);
  const [topicOpen, setTopicOpen] = useState(false);
  const [replyPrivacy, setReplyPrivacy] = useState("everyone");
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [pollDurationHours, setPollDurationHours] = useState(24);
  const [submitting, setSubmitting] = useState(false);
  const [polishing, setPolishing] = useState(false);

  const handlePolish = async () => {
    const trimmed = content.trim();
    if (polishing || mode === "poll" || trimmed.length < 8) {
      if (mode !== "poll" && trimmed.length < 8) {
        toast.info("Write a short sentence first to polish with AI.");
      }
      return;
    }
    const previousText = content;
    setPolishing(true);
    try {
      const res = await axios.post(
        apiUrl("/api/v1/ai/pulse/polish"),
        { text: trimmed, mode },
        { withCredentials: true }
      );
      if (res.data?.success && res.data.polished) {
        setContent(res.data.polished.slice(0, activeMode.maxLen));
        toast.success("Polished with Nova AI", {
          action: {
            label: "Undo",
            onClick: () => setContent(previousText),
          },
        });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't polish your draft right now."));
    } finally {
      setPolishing(false);
    }
  };

  const activeMode = PULSE_MODES.find((m) => m.id === mode) || PULSE_MODES[0];

  const mention = useMentionAutocomplete({
    value: content,
    onChange: (next) => setContent(next.slice(0, activeMode.maxLen)),
    inputRef,
    allowHashtags: true,
    disabled: submitting,
  });

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (submitting) return;

    const payload = {
      type: mode,
      topic,
      replyPrivacy,
      content: content.trim(),
    };

    if (mode === "discussion") {
      if (!payload.content) {
        toast.error("Write your question or perspective first.");
        return;
      }
      payload.title = title.trim();
    } else if (mode === "thought") {
      if (!payload.content) {
        toast.error("Write a thought to post.");
        return;
      }
    } else if (mode === "poll") {
      const q = pollQuestion.trim() || payload.content;
      const cleanOpts = [
        ...new Set(pollOptions.map((o) => o.trim()).filter(Boolean)),
      ].slice(0, 4);
      if (!q) {
        toast.error("Enter a poll question.");
        return;
      }
      if (cleanOpts.length < 2) {
        toast.error("Add at least 2 unique poll options.");
        return;
      }
      payload.poll = {
        question: q,
        options: cleanOpts,
        durationHours: pollDurationHours || null,
      };
    }

    setSubmitting(true);
    try {
      const res = await axios.post(apiUrl("/api/v1/pulse"), payload, {
        withCredentials: true,
      });
      if (res.data?.success && res.data.pulse) {
        onCreated?.(res.data.pulse);
        setTitle("");
        setContent("");
        setPollQuestion("");
        setPollOptions(["", ""]);
        setPollDurationHours(24);
        toast.success("Pulse published!");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to publish Pulse."));
    } finally {
      setSubmitting(false);
    }
  };

  const canPost =
    mode === "poll"
      ? Boolean(
          (pollQuestion.trim() || content.trim()) &&
            [...new Set(pollOptions.map((o) => o.trim()).filter(Boolean))]
              .length >= 2
        )
      : content.trim().length > 0;

  return (
    <form
      onSubmit={handleSubmit}
      className="relative z-30 rounded-2xl bg-[var(--surface)]/85 backdrop-blur-xl border border-[var(--border)]/70 p-3 sm:p-3.5 space-y-3 sm:space-y-2.5 shadow-[0_10px_28px_-18px_rgba(0,0,0,0.35)] transition-colors focus-within:border-[var(--primary)]/40 focus-within:shadow-[0_12px_32px_-18px_var(--glow)]"
    >
      {/* Mobile full-width balanced segmented control (zero dead space on right!) */}
      <div className="sm:hidden grid grid-cols-3 gap-0.5 p-1 rounded-xl bg-[var(--surface-2)]/85 border border-[var(--border)]/55">
        {PULSE_MODES.map((m) => {
          const Icon = MODE_ICONS[m.id];
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer outline-none focus-visible:!shadow-none ${
                active
                  ? "bg-grad-btn text-white shadow-sm"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              <Icon className="size-3.5 shrink-0" strokeWidth={2.2} />
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Row 1: Avatar + Input (+ Mode pills on desktop) */}
      <div className="flex items-start gap-2.5 sm:gap-3">
        <Avatar className="size-9 shrink-0 mt-0.5 ring-1 ring-[var(--border)]">
          <AvatarImage src={user?.profilePicture} />
          <AvatarFallback className="text-xs font-semibold">
            {getDisplayName(user, "U").charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>

        <div className="flex-1 min-w-0 space-y-2">
          {/* Desktop mode pills (untouched) */}
          <div className="hidden sm:flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--surface-2)]/85 border border-[var(--border)]/60">
              {PULSE_MODES.map((m) => {
                const Icon = MODE_ICONS[m.id];
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer outline-none focus-visible:!shadow-none ${
                      active
                        ? "bg-grad-btn text-white shadow-sm"
                        : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <Icon className="size-3" strokeWidth={2.2} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {mode === "discussion" && (
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value.slice(0, 140))}
              placeholder="Title (optional)…"
              className="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-2)]/70 border border-[var(--border)]/60 text-[13px] font-semibold text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/80 outline-none focus:border-[var(--primary)]/60 focus-visible:!shadow-none"
            />
          )}

          {mode === "poll" && (
            <input
              type="text"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value.slice(0, 240))}
              placeholder="Ask a question…"
              className="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-2)]/70 border border-[var(--border)]/60 text-[13px] font-semibold text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/80 outline-none focus:border-[var(--primary)]/60 focus-visible:!shadow-none"
            />
          )}

          <div className="relative">
            <MentionAutocomplete state={mention} placement="bottom" />
            <textarea
              ref={inputRef}
              value={content}
              rows={mode === "discussion" ? 3 : 1}
              onChange={(e) => {
                const next = e.target.value.slice(0, activeMode.maxLen);
                setContent(next);
                mention.updateTriggerFromElement(e.target, next);
              }}
              onKeyDown={(e) => {
                mention.handleKeyDown(e);
              }}
              {...mention.bindHandlers}
              placeholder={
                mode === "thought"
                  ? "What's on your mind? (#tag, @user)"
                  : activeMode.placeholder
              }
              className="w-full bg-transparent text-[14.5px] sm:text-[14px] leading-relaxed text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/75 resize-none outline-none focus-visible:!shadow-none border-none p-0 pt-1 sm:pt-0 min-h-[34px] sm:min-h-[30px]"
            />
          </div>

          {/* Poll Options Builder */}
          {mode === "poll" && (
            <div className="space-y-1.5 pt-0.5">
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={80}
                    value={opt}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPollOptions((prev) =>
                        prev.map((item, i) => (i === idx ? val : item))
                      );
                    }}
                    placeholder={`Option ${idx + 1}`}
                    className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--surface-2)]/70 border border-[var(--border)]/65 text-[12.5px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/75 outline-none focus:border-[var(--primary)]/60 focus-visible:!shadow-none"
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="size-7 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="Remove option"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}

              <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                {pollOptions.length < 4 ? (
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => [...prev, ""])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-2)] border border-[var(--border)]/70 hover:border-[var(--primary)]/45 text-[11px] font-semibold text-[var(--foreground)] cursor-pointer"
                  >
                    <Plus className="size-3" />
                    <span>Add option</span>
                  </button>
                ) : (
                  <span className="text-[10.5px] text-[var(--muted-foreground)]">
                    Max 4 options
                  </span>
                )}

                <div className="flex items-center gap-1 flex-wrap">
                  {POLL_DURATIONS.map((d) => (
                    <button
                      key={d.val}
                      type="button"
                      onClick={() => setPollDurationHours(d.val)}
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border cursor-pointer transition-colors ${
                        pollDurationHours === d.val
                          ? "bg-[var(--primary)]/15 border-[var(--primary)]/50 text-[var(--primary)]"
                          : "bg-[var(--surface-2)]/60 border-[var(--border)]/60 text-[var(--muted-foreground)]"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Compact Single-Row Footer Controls (zero awkward wrap on mobile!) */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2 flex-nowrap pt-2 border-t border-[var(--border)]/45">
        <div className="flex items-center gap-1.5 min-w-0">
          <Popover open={topicOpen} onOpenChange={setTopicOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Choose topic"
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)]/70 hover:border-[var(--primary)]/45 text-[10.5px] sm:text-[11px] font-semibold text-[var(--foreground)] outline-none focus-visible:!shadow-none cursor-pointer shrink-0 transition-colors"
              >
                <span>#{PULSE_TOPIC_LABELS[topic] || "General"}</span>
                <ChevronDown
                  className={`size-3 text-[var(--muted-foreground)] transition-transform duration-200 ${
                    topicOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              sideOffset={6}
              className="w-36 p-1 rounded-2xl bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--border)] shadow-xl"
            >
              {PULSE_TOPICS.map((t) => {
                const active = topic === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTopic(t.id);
                      setTopicOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[12px] font-medium transition-colors cursor-pointer outline-none focus-visible:!shadow-none ${
                      active
                        ? "bg-[var(--primary)]/14 text-[var(--primary)] font-semibold"
                        : "text-[var(--foreground)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    <span>#{t.label}</span>
                    {active && <Check className="size-3.5 shrink-0" strokeWidth={2.5} />}
                  </button>
                );
              })}
            </PopoverContent>
          </Popover>

          <button
            type="button"
            onClick={() =>
              setReplyPrivacy((p) => (p === "everyone" ? "following" : "everyone"))
            }
            className="inline-flex items-center justify-center gap-1 h-7 px-2 sm:px-2.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)]/70 hover:border-[var(--primary)]/40 text-[11px] font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer shrink-0"
            title={`Who can reply: ${replyPrivacy === "everyone" ? "Everyone" : "Following"}`}
            aria-label={`Who can reply: ${replyPrivacy === "everyone" ? "Everyone" : "Following"}`}
          >
            {replyPrivacy === "everyone" ? (
              <>
                <Globe className="size-3.5 sm:size-3" />
                <span className="hidden sm:inline">Everyone</span>
              </>
            ) : (
              <>
                <Users className="size-3.5 sm:size-3 text-[var(--primary)]" />
                <span className="hidden sm:inline">Following</span>
              </>
            )}
          </button>

          <VoiceDictationButton
            size="xs"
            onTranscript={(spoken) =>
              setContent((prev) =>
                `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${spoken}`.slice(
                  0,
                  activeMode.maxLen
                )
              )
            }
          />

          {mode !== "poll" && (
            <button
              type="button"
              onClick={handlePolish}
              disabled={polishing || content.trim().length < 8}
              title="Polish draft with Nova AI"
              aria-label="Polish draft with Nova AI"
              className="inline-flex items-center justify-center size-7 rounded-full bg-[var(--primary)]/12 border border-[var(--primary)]/30 text-[var(--primary)] hover:bg-[var(--primary)]/20 active:scale-95 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              {polishing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Sparkles className="size-3.5" />
              )}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`text-[10.5px] tabular-nums ${
              content.length === 0 ? "hidden sm:inline" : ""
            } ${
              content.length > activeMode.maxLen - 40
                ? "text-rose-400 font-semibold"
                : "text-[var(--muted-foreground)]"
            }`}
          >
            {content.length}/{activeMode.maxLen}
          </span>

          <button
            type="submit"
            disabled={!canPost || submitting}
            className={`inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-full text-[12px] font-semibold transition-all active:scale-95 cursor-pointer disabled:pointer-events-none ${
              canPost && !submitting
                ? "bg-grad-btn text-white shadow-sm hover:opacity-95"
                : "bg-[var(--surface-2)] text-[var(--muted-foreground)] border border-[var(--border)]/70"
            }`}
          >
            {submitting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <span>Post</span>
            )}
          </button>
        </div>
      </div>
    </form>
  );
};

export default PulseComposer;
