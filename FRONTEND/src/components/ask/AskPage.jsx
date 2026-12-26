import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import {
  Copy,
  EyeOff,
  HelpCircle,
  Loader2,
  MessageSquareHeart,
  Send,
  Trash2,
  User,
  Zap,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { apiUrl } from "@/lib/api";
import { setActivityBadgesPartial } from "@/lib/activityBadges";
import { getDisplayName, getErrorMessage } from "@/lib/utils";
import { formatShortTime } from "@/components/pulse/pulseConstants";

const AskPage = () => {
  const navigate = useNavigate();

  const [tab, setTab] = useState("pending");
  const [asks, setAsks] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [allowAsk, setAllowAsk] = useState(true);
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);

  const [activeId, setActiveId] = useState(null);
  const [answerText, setAnswerText] = useState("");
  const [shareToPulse, setShareToPulse] = useState(true);
  const [sendingId, setSendingId] = useState("");
  const [deletingId, setDeletingId] = useState("");

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(apiUrl(`/api/v1/ask/inbox?status=${tab}`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        setAsks(res.data.asks || []);
        setPendingCount(Number(res.data.pendingCount || 0));
        setAllowAsk(res.data.allowAsk !== false);
        setUsername(res.data.username || "");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to load Ask inbox."));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    if (!loading) setActivityBadgesPartial({ pendingAsks: pendingCount });
  }, [loading, pendingCount]);

  const handleToggleAllowAsk = async () => {
    if (toggling) return;
    setToggling(true);
    try {
      const res = await axios.patch(
        apiUrl("/api/v1/ask/settings/toggle"),
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        setAllowAsk(Boolean(res.data.allowAsk));
        toast.success(res.data.message);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to update Ask setting."));
    } finally {
      setToggling(false);
    }
  };

  const handleCopyLink = async () => {
    const link = username
      ? `${window.location.origin}/profile/${username}`
      : window.location.origin;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Profile Ask link copied! Share it anywhere.");
    } catch {
      toast.error("Unable to copy link.");
    }
  };

  const handleAnswer = async (ask) => {
    const trimmed = answerText.trim();
    if (!trimmed || sendingId) return;
    setSendingId(ask._id);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/ask/${ask._id}/answer`),
        { answer: trimmed, shareToPulse },
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success(res.data.message);
        setAsks((prev) => prev.filter((a) => a._id !== ask._id));
        setPendingCount((prev) => Math.max(0, prev - 1));
        setActiveId(null);
        setAnswerText("");
        if (res.data.pulse?._id) {
          navigate(`/pulse/${res.data.pulse._id}`);
        }
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to publish answer."));
    } finally {
      setSendingId("");
    }
  };

  const handleDelete = async (askId) => {
    if (deletingId) return;
    setDeletingId(askId);
    try {
      const res = await axios.delete(apiUrl(`/api/v1/ask/${askId}`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        const wasPending = asks.find((a) => a._id === askId)?.status === "pending";
        setAsks((prev) => prev.filter((a) => a._id !== askId));
        if (wasPending) setPendingCount((prev) => Math.max(0, prev - 1));
        toast.success("Question removed.");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to delete question."));
    } finally {
      setDeletingId("");
    }
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
      {/* Header */}
      <header className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="size-10 rounded-2xl bg-pink-500/15 border border-pink-500/30 flex items-center justify-center text-pink-400 shrink-0">
            <MessageSquareHeart className="size-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-[19px] sm:text-[22px] font-bold tracking-tight text-[var(--foreground)] leading-none">
              Nova Ask
            </h1>
            <p className="text-[11.5px] text-[var(--muted-foreground)] mt-1">
              Anonymous &amp; public questions from your profile.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[var(--surface)]/80 border border-[var(--border)]/70 hover:border-[var(--primary)]/45 text-xs font-semibold text-[var(--foreground)] cursor-pointer transition-colors"
          >
            <Copy className="size-3.5" />
            <span>Share link</span>
          </button>

          <button
            type="button"
            disabled={toggling}
            onClick={handleToggleAllowAsk}
            className={`h-8 px-3 rounded-full text-xs font-semibold border cursor-pointer transition-all disabled:opacity-50 ${
              allowAsk
                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-400"
                : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--muted-foreground)]"
            }`}
          >
            {allowAsk ? "Accepting: ON" : "Paused"}
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        {[
          { id: "pending", label: "Pending", count: pendingCount },
          { id: "answered", label: "Answered" },
        ].map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setActiveId(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                active
                  ? "bg-[var(--primary)] border-[var(--primary)] text-white shadow-sm"
                  : "bg-[var(--surface)]/75 border-[var(--border)]/70 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              <span>{t.label}</span>
              {t.count > 0 && (
                <span
                  className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                    active ? "bg-white/25 text-white" : "bg-pink-500 text-white"
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Inbox List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 gap-2 text-xs text-[var(--muted-foreground)]">
          <Loader2 className="size-5 animate-spin text-[var(--primary)]" />
          <span>Loading questions…</span>
        </div>
      ) : asks.length === 0 ? (
        <div className="rounded-3xl bg-[var(--surface)]/70 border border-[var(--border)]/60 p-10 text-center space-y-2.5">
          <div className="mx-auto size-12 rounded-2xl bg-pink-500/12 text-pink-400 flex items-center justify-center">
            <HelpCircle className="size-6" />
          </div>
          <p className="text-sm font-bold text-[var(--foreground)]">
            {tab === "pending"
              ? "No pending questions yet"
              : "No answered questions yet"}
          </p>
          <p className="text-xs text-[var(--muted-foreground)] max-w-xs mx-auto">
            Share your Nova profile link so friends can send you public or anonymous AMA questions!
          </p>
          <button
            type="button"
            onClick={handleCopyLink}
            className="mt-1 px-4 py-1.5 rounded-full bg-grad-btn text-white text-xs font-semibold cursor-pointer"
          >
            Copy Profile Ask Link
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 items-start">
          {asks.map((ask) => {
            const isReplying = activeId === ask._id;
            return (
              <div
                key={ask._id}
                className="rounded-2xl bg-[var(--surface)]/80 border border-[var(--border)]/70 p-4 space-y-3"
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {ask.isAnonymous ? (
                      <div className="size-8 rounded-full bg-gradient-to-tr from-pink-500/25 to-purple-500/25 border border-pink-400/30 flex items-center justify-center text-pink-300 shrink-0">
                        <EyeOff className="size-3.5" />
                      </div>
                    ) : (
                      <Avatar className="size-8 ring-1 ring-[var(--border)] shrink-0">
                        <AvatarImage src={ask.sender?.profilePicture} />
                        <AvatarFallback className="text-[11px] font-bold">
                          {getDisplayName(ask.sender, "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--foreground)] truncate flex items-center gap-1.5">
                        <span>
                          {ask.isAnonymous
                            ? "Anonymous"
                            : `@${ask.sender?.username || "user"}`}
                        </span>
                        <span className="text-[10.5px] font-normal text-[var(--muted-foreground)]">
                          · {formatShortTime(ask.createdAt)}
                        </span>
                      </p>
                      <p className="text-[10.5px] text-[var(--muted-foreground)] flex items-center gap-1">
                        {ask.isAnonymous ? "Identity hidden" : (
                          <>
                            <User className="size-2.5" />
                            Public question
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === ask._id}
                    onClick={() => handleDelete(ask._id)}
                    aria-label="Delete question"
                    className="size-7 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer transition-colors"
                  >
                    {deletingId === ask._id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </button>
                </div>

                {/* Question card */}
                <div className="rounded-2xl bg-gradient-to-br from-pink-500/12 via-purple-500/10 to-indigo-500/10 border border-pink-500/20 px-3.5 py-3">
                  <p className="text-[14.5px] font-semibold text-[var(--foreground)] leading-snug whitespace-pre-wrap break-words">
                    {ask.question}
                  </p>
                </div>

                {/* Answered view */}
                {ask.status === "answered" ? (
                  <div className="space-y-2">
                    <p className="text-[13.5px] text-[var(--foreground)]/90 leading-relaxed whitespace-pre-wrap break-words">
                      {ask.answer}
                    </p>
                    {ask.pulseId && (
                      <button
                        type="button"
                        onClick={() => navigate(`/pulse/${ask.pulseId}`)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                      >
                        <Zap className="size-3" />
                        View on Nova Pulse →
                      </button>
                    )}
                  </div>
                ) : isReplying ? (
                  <div className="space-y-2.5">
                    <textarea
                      autoFocus
                      rows={3}
                      maxLength={1000}
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      placeholder="Write your reply…"
                      className="w-full px-3 py-2.5 rounded-2xl bg-[var(--surface-2)]/80 border border-[var(--border)]/75 text-[14px] text-[var(--foreground)] outline-none focus:border-[var(--primary)]/60 resize-none"
                    />
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShareToPulse((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-all ${
                          shareToPulse
                            ? "bg-[var(--primary)]/15 border-[var(--primary)]/45 text-[var(--primary)]"
                            : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--muted-foreground)]"
                        }`}
                      >
                        <Zap className="size-3" />
                        <span>{shareToPulse ? "Share card to Pulse: ON" : "Private answer"}</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(null);
                            setAnswerText("");
                          }}
                          className="px-3 py-1.5 rounded-full text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!answerText.trim() || sendingId === ask._id}
                          onClick={() => handleAnswer(ask)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-grad-btn text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                        >
                          {sendingId === ask._id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Send className="size-3.5" />
                          )}
                          <span>{shareToPulse ? "Publish Answer" : "Save Answer"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(ask._id);
                      setAnswerText("");
                      setShareToPulse(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-grad-btn text-white text-xs font-semibold shadow-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                  >
                    <Zap className="size-3.5" />
                    <span>Answer on Pulse</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AskPage;
