import React, { useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import {
  BarChart2,
  Bookmark,
  Check,
  Clock,
  CornerDownRight,
  Flag,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Quote,
  Repeat2,
  Send,
  Share2,
  Sparkles,
  Trash2,
  VolumeX,
  X,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import RichText from "@/components/common/RichText";
import LinkPreviewCard from "@/components/common/LinkPreviewCard";
import MentionAutocomplete, {
  useMentionAutocomplete,
} from "@/components/common/MentionAutocomplete";
import SharePulseDialog from "@/components/pulse/SharePulseDialog";
import QuotePulseDialog from "@/components/pulse/QuotePulseDialog";
import { extractFirstUrl } from "@/lib/linkPreview";
import { apiUrl } from "@/lib/api";
import { fmtCount, getDisplayName, getErrorMessage } from "@/lib/utils";
import {
  formatShortTime,
  PULSE_TOPIC_LABELS,
} from "@/components/pulse/pulseConstants";

const ReplyItem = ({
  reply,
  myId,
  isPulseOwner,
  isNested = false,
  onLikeReply,
  onDeleteReply,
  onReplyClick,
}) => {
  const navigate = useNavigate();
  const author = reply.author || {};
  const authorId = (author._id || author)?.toString();
  const isOwner = authorId === myId || isPulseOwner;
  const liked = (reply.likes || []).some((id) => String(id?._id || id) === myId);

  return (
    <div className={`flex items-start gap-2.5 ${isNested ? "ml-8 mt-2.5 pl-3 border-l border-[var(--border)]/65" : ""}`}>
      <Avatar
        onClick={() => navigate(`/profile/${author.username || author._id}`)}
        className={`${isNested ? "size-6" : "size-7"} shrink-0 cursor-pointer ring-1 ring-[var(--border)]`}
      >
        <AvatarImage src={author.profilePicture} />
        <AvatarFallback className="text-[10px]">
          {getDisplayName(author, "U").charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => navigate(`/profile/${author.username || author._id}`)}
            className="text-[12px] font-semibold text-[var(--foreground)] hover:underline cursor-pointer"
          >
            {getDisplayName(author, "User")}
          </button>
          {author.username && (
            <span className="text-[11px] text-[var(--muted-foreground)]">
              @{author.username}
            </span>
          )}
          <span className="text-[10.5px] text-[var(--muted-foreground)]/75">
            · {formatShortTime(reply.createdAt)}
          </span>
        </div>

        <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--foreground)]/92 whitespace-pre-wrap break-words">
          <RichText text={reply.content} />
        </p>

        <div className="flex items-center gap-4 mt-1.5">
          <button
            type="button"
            onClick={() => onLikeReply(reply._id)}
            className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
              liked
                ? "text-rose-500"
                : "text-[var(--muted-foreground)] hover:text-rose-400"
            }`}
          >
            <Heart className={`size-3.5 ${liked ? "fill-rose-500" : ""}`} />
            {(reply.likes?.length || 0) > 0 && <span>{reply.likes.length}</span>}
          </button>

          {!isNested && (
            <button
              type="button"
              onClick={() => onReplyClick(reply)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-foreground)] hover:text-[var(--primary)] cursor-pointer transition-colors"
            >
              <CornerDownRight className="size-3.5" />
              <span>Reply</span>
            </button>
          )}

          {isOwner && (
            <button
              type="button"
              onClick={() => onDeleteReply(reply._id)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted-foreground)] hover:text-rose-400 cursor-pointer transition-colors"
              aria-label="Delete reply"
            >
              <Trash2 className="size-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const REPORT_OPTIONS = [
  { id: "spam", label: "Spam" },
  { id: "harassment", label: "Harassment" },
  { id: "hate", label: "Hate speech" },
  { id: "misinformation", label: "Misinformation" },
  { id: "other", label: "Other" },
];

const PulseCard = ({
  pulse,
  onUpdated,
  onDeleted,
  onTopicClick,
  onMutedAuthor,
  onQuoteCreated,
  onPinToggled,
  defaultExpandReplies = false,
}) => {
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const myId = user?._id?.toString() || "";

  const author = pulse.author || {};
  const authorId = (author._id || author)?.toString() || "";
  const isOwner = Boolean(myId && authorId && myId === authorId);

  const [menuOpen, setMenuOpen] = useState(false);
  const [reportMode, setReportMode] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [muting, setMuting] = useState(false);
  const [pinning, setPinning] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(pulse.title || "");
  const [editContent, setEditContent] = useState(pulse.content || "");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [repliesOpen, setRepliesOpen] = useState(defaultExpandReplies);
  const [repliesLoaded, setRepliesLoaded] = useState(false);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [replies, setReplies] = useState([]);
  const [replyText, setReplyText] = useState("");
  const [replyTarget, setReplyTarget] = useState(null); // top-level reply being replied to
  const [replySending, setReplySending] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [repostMenuOpen, setRepostMenuOpen] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState("");
  const replyInputRef = useRef(null);

  const canSummarize =
    pulse.type === "discussion" || (pulse.replyCount || 0) >= 3;

  const handleToggleSummary = async () => {
    if (summaryOpen) {
      setSummaryOpen(false);
      return;
    }
    setSummaryOpen(true);
    if (aiSummary || summaryLoading) return;
    setSummaryLoading(true);
    try {
      const res = await axios.post(
        apiUrl("/api/v1/ai/pulse/summarize"),
        { pulseId: pulse._id },
        { withCredentials: true }
      );
      if (res.data?.success && res.data.summary) {
        setAiSummary(res.data.summary);
      } else {
        setSummaryOpen(false);
        toast.error("Couldn't generate summary right now.");
      }
    } catch (err) {
      setSummaryOpen(false);
      toast.error(getErrorMessage(err, "Couldn't summarize this thread right now."));
    } finally {
      setSummaryLoading(false);
    }
  };

  const replyMention = useMentionAutocomplete({
    value: replyText,
    onChange: (next) => setReplyText(next.slice(0, 1000)),
    inputRef: replyInputRef,
    allowHashtags: true,
    disabled: replySending,
  });

  const liked = (pulse.likes || []).some((id) => String(id?._id || id) === myId);
  const reposted = (pulse.reposts || []).some((id) => String(id?._id || id) === myId);
  const bookmarked = (pulse.bookmarks || []).some((id) => String(id?._id || id) === myId);

  const previewUrl = useMemo(
    () => extractFirstUrl(pulse.content || pulse.poll?.question || ""),
    [pulse.content, pulse.poll?.question]
  );

  const pollStats = useMemo(() => {
    if (pulse.type !== "poll" || !pulse.poll?.options) return null;
    const total = pulse.poll.options.reduce(
      (sum, o) => sum + (o.votes?.length || 0),
      0
    );
    const myVoteIdx = pulse.poll.options.findIndex((o) =>
      (o.votes || []).some((v) => String(v?._id || v) === myId)
    );
    const expired = Boolean(
      pulse.poll.expiresAt && new Date(pulse.poll.expiresAt).getTime() < Date.now()
    );
    return { total, myVoteIdx, expired };
  }, [pulse.type, pulse.poll, myId]);

  const loadReplies = async () => {
    setRepliesLoading(true);
    try {
      const res = await axios.get(apiUrl(`/api/v1/pulse/${pulse._id}`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        setReplies(res.data.replies || []);
        setRepliesLoaded(true);
      }
    } catch {
      toast.error("Unable to load replies.");
    } finally {
      setRepliesLoading(false);
    }
  };

  React.useEffect(() => {
    if (defaultExpandReplies && !repliesLoaded) {
      loadReplies();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when thread view opens
  }, [defaultExpandReplies]);

  const toggleReplies = () => {
    const next = !repliesOpen;
    setRepliesOpen(next);
    if (next && !repliesLoaded) {
      loadReplies();
    }
  };

  const handleToggle = async (action) => {
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/pulse/${pulse._id}/${action}`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        if (action === "like") onUpdated?.({ ...pulse, likes: res.data.likes });
        if (action === "repost") onUpdated?.({ ...pulse, reposts: res.data.reposts });
        if (action === "bookmark") {
          onUpdated?.({ ...pulse, bookmarks: res.data.bookmarks });
          toast.success(res.data.message);
        }
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Action failed."));
    }
  };

  const handleVote = async (optionIndex) => {
    if (pollStats?.expired) return;
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/pulse/${pulse._id}/poll/vote`),
        { optionIndex },
        { withCredentials: true }
      );
      if (res.data?.success && res.data.poll) {
        onUpdated?.({ ...pulse, poll: res.data.poll });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to vote."));
    }
  };

  const handleSaveEdit = async () => {
    if (savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await axios.patch(
        apiUrl(`/api/v1/pulse/${pulse._id}`),
        {
          title: pulse.type === "discussion" ? editTitle : undefined,
          content: editContent,
        },
        { withCredentials: true }
      );
      if (res.data?.success && res.data.pulse) {
        onUpdated?.(res.data.pulse);
        setEditing(false);
        toast.success("Pulse updated.");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to update Pulse."));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setMenuOpen(false);
    try {
      const res = await axios.delete(apiUrl(`/api/v1/pulse/${pulse._id}`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        onDeleted?.(pulse._id);
        toast.success("Pulse deleted.");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to delete Pulse."));
    } finally {
      setDeleting(false);
    }
  };

  const handleTogglePin = async () => {
    if (pinning || !isOwner) return;
    setPinning(true);
    setMenuOpen(false);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/pulse/${pulse._id}/pin`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success(res.data.message);
        if (onPinToggled) {
          onPinToggled(pulse._id, Boolean(res.data.pinned));
        } else {
          onUpdated?.({ ...pulse, isPinned: Boolean(res.data.pinned) });
        }
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to update pin."));
    } finally {
      setPinning(false);
    }
  };

  const handleMuteAuthor = async () => {
    if (muting || !authorId) return;
    setMuting(true);
    setMenuOpen(false);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/pulse/mute/${authorId}`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        if (onMutedAuthor && res.data.muted) {
          onMutedAuthor(authorId, author.username);
        } else {
          toast.success(res.data.message);
        }
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to mute author."));
    } finally {
      setMuting(false);
    }
  };

  const handleReport = async (reason) => {
    if (reporting) return;
    setReporting(true);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/pulse/${pulse._id}/report`),
        { reason },
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success(res.data.message);
      }
      setReportMode(false);
      setMenuOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to submit report."));
    } finally {
      setReporting(false);
    }
  };

  const handleSendReply = async (e) => {
    e?.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || replySending) return;
    setReplySending(true);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/pulse/${pulse._id}/reply`),
        {
          content: trimmed,
          parentReplyId: replyTarget?._id || null,
        },
        { withCredentials: true }
      );
      if (res.data?.success && res.data.reply) {
        const newReply = res.data.reply;
        if (replyTarget?._id) {
          setReplies((prev) =>
            prev.map((r) =>
              String(r._id) === String(replyTarget._id)
                ? { ...r, children: [...(r.children || []), newReply] }
                : r
            )
          );
        } else {
          setReplies((prev) => [...prev, newReply]);
        }
        setReplyText("");
        setReplyTarget(null);
        onUpdated?.({ ...pulse, replyCount: res.data.replyCount });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to post reply."));
    } finally {
      setReplySending(false);
    }
  };

  const handleLikeReply = async (replyId) => {
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/pulse/reply/${replyId}/like`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        setReplies((prev) =>
          prev.map((r) => {
            if (String(r._id) === String(replyId)) {
              return { ...r, likes: res.data.likes };
            }
            if (r.children?.length) {
              return {
                ...r,
                children: r.children.map((c) =>
                  String(c._id) === String(replyId)
                    ? { ...c, likes: res.data.likes }
                    : c
                ),
              };
            }
            return r;
          })
        );
      }
    } catch {
      toast.error("Unable to update like.");
    }
  };

  const handleDeleteReply = async (replyId) => {
    try {
      const res = await axios.delete(apiUrl(`/api/v1/pulse/reply/${replyId}`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        setReplies((prev) =>
          prev
            .filter((r) => String(r._id) !== String(replyId))
            .map((r) => ({
              ...r,
              children: (r.children || []).filter(
                (c) => String(c._id) !== String(replyId)
              ),
            }))
        );
        onUpdated?.({ ...pulse, replyCount: res.data.replyCount });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to delete reply."));
    }
  };

  const handleShare = () => {
    setShareOpen(true);
  };

  const topicLabel = PULSE_TOPIC_LABELS[pulse.topic] || "General";

  return (
    <article className={`rounded-2xl bg-[var(--surface)]/75 backdrop-blur-xl border border-[var(--border)]/60 p-4 transition-colors duration-200 hover:border-[var(--primary)]/25 ${repliesOpen ? "overflow-visible relative z-20" : "overflow-hidden"}`}>
      {/* Header */}
      <div className="flex items-start gap-3">
        <Avatar
          onClick={() => navigate(`/profile/${author.username || author._id}`)}
          className="size-10 shrink-0 cursor-pointer ring-1 ring-[var(--border)]"
        >
          <AvatarImage src={author.profilePicture} />
          <AvatarFallback className="text-xs font-semibold">
            {getDisplayName(author, "U").charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/profile/${author.username || author._id}`)
                  }
                  className="text-[13.5px] font-semibold text-[var(--foreground)] hover:underline truncate cursor-pointer"
                >
                  {getDisplayName(author, "User")}
                </button>
                {author.username && (
                  <span className="text-[12px] text-[var(--muted-foreground)] truncate">
                    @{author.username}
                  </span>
                )}
                <span className="text-[11px] text-[var(--muted-foreground)]/75">
                  · {formatShortTime(pulse.createdAt)}
                </span>
                {pulse.editedAt && (
                  <span className="text-[10px] text-[var(--muted-foreground)]/70">
                    (edited)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => onTopicClick?.(pulse.topic)}
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--primary)]/12 text-[var(--primary)] hover:bg-[var(--primary)]/20 transition-colors cursor-pointer"
                >
                  #{topicLabel}
                </button>
                {pulse.type === "discussion" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/12 text-cyan-400">
                    Discussion
                  </span>
                )}
                {pulse.type === "poll" && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/12 text-amber-400">
                    Poll{pollStats?.expired ? " · Ended" : ""}
                  </span>
                )}
                {pulse.isPinned && (
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--primary)]/16 text-[var(--primary)] border border-[var(--primary)]/30">
                    <Pin className="size-2.5" />
                    Pinned
                  </span>
                )}
                {pulse.replyPrivacy === "following" && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] text-[var(--muted-foreground)]">
                    <Lock className="size-2.5" />
                    Following can reply
                  </span>
                )}
              </div>
            </div>

            <Popover
              open={menuOpen}
              onOpenChange={(open) => {
                setMenuOpen(open);
                if (!open) setReportMode(false);
              }}
            >
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="size-7 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer outline-none"
                  aria-label="Pulse options"
                >
                  <MoreHorizontal className="size-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-44 p-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xl"
              >
                {isOwner ? (
                  <>
                    <button
                      type="button"
                      onClick={handleTogglePin}
                      disabled={pinning}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer disabled:opacity-50"
                    >
                      {pulse.isPinned ? (
                        <>
                          <PinOff className="size-3.5 text-[var(--primary)]" />
                          <span>Unpin from Profile</span>
                        </>
                      ) : (
                        <>
                          <Pin className="size-3.5 text-[var(--primary)]" />
                          <span>Pin to Profile</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditTitle(pulse.title || "");
                        setEditContent(pulse.content || "");
                        setEditing(true);
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      <Pencil className="size-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={deleting}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Delete</span>
                    </button>
                  </>
                ) : reportMode ? (
                  <div className="space-y-0.5">
                    <p className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Report reason
                    </p>
                    {REPORT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={reporting}
                        onClick={() => handleReport(opt.id)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--foreground)] hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer disabled:opacity-50"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleMuteAuthor}
                      disabled={muting}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer disabled:opacity-50"
                    >
                      <VolumeX className="size-3.5" />
                      <span className="truncate">
                        Mute @{author.username || "user"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportMode(true)}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Flag className="size-3.5" />
                      <span>Report Pulse</span>
                    </button>
                  </>
                )}
              </PopoverContent>
            </Popover>
          </div>

          {/* Body / Inline Editor */}
          {editing ? (
            <div className="mt-3 space-y-2">
              {pulse.type === "discussion" && (
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value.slice(0, 140))}
                  placeholder="Title (optional)"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] outline-none focus:border-[var(--primary)]"
                />
              )}
              <textarea
                value={editContent}
                rows={pulse.type === "discussion" ? 4 : 3}
                onChange={(e) =>
                  setEditContent(
                    e.target.value.slice(0, pulse.type === "discussion" ? 2000 : 500)
                  )
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[13.5px] text-[var(--foreground)] outline-none focus:border-[var(--primary)] resize-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-3 py-1 rounded-full text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-grad-btn text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
                  <span>Save</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-2.5 space-y-2">
              {/* Embedded Nova Ask Q&A Card */}
              {pulse.askCard?.question && (
                <div className="rounded-2xl bg-gradient-to-br from-pink-500/14 via-purple-500/10 to-indigo-500/12 border border-pink-500/25 px-3.5 py-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-pink-400">
                    <span>ASK</span>
                    <span className="opacity-50">·</span>
                    <span>
                      {pulse.askCard.isAnonymous
                        ? "Anonymous"
                        : `@${pulse.askCard.askerUsername || "user"}`}
                    </span>
                  </div>
                  <p className="text-[14px] font-semibold text-[var(--foreground)] leading-snug whitespace-pre-wrap break-words">
                    {pulse.askCard.question}
                  </p>
                </div>
              )}

              {pulse.title && (
                <h3
                  onClick={() => navigate(`/pulse/${pulse._id}`)}
                  className="text-[15.5px] font-bold text-[var(--foreground)] leading-snug cursor-pointer hover:text-[var(--primary)] transition-colors"
                >
                  {pulse.title}
                </h3>
              )}

              {pulse.content && (
                <p className="text-[14px] leading-relaxed text-[var(--foreground)]/92 whitespace-pre-wrap break-words">
                  <RichText text={pulse.content} />
                </p>
              )}

              {/* Rich Link Preview Card (YouTube / GitHub / Articles) */}
              {previewUrl && <LinkPreviewCard url={previewUrl} variant="pulse" />}

              {/* Embedded Quoted Pulse Card (X / Threads style) */}
              {pulse.isQuote &&
                (pulse.quotedPulse ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/pulse/${pulse.quotedPulse._id}`)}
                    className="w-full text-left mt-2 rounded-2xl border border-[var(--border)]/75 bg-[var(--surface-2)]/45 hover:bg-[var(--surface-2)]/75 hover:border-[var(--primary)]/40 p-3 space-y-1.5 transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar className="size-5 shrink-0 ring-1 ring-[var(--border)]">
                        <AvatarImage src={pulse.quotedPulse.author?.profilePicture} />
                        <AvatarFallback className="text-[9px] font-bold">
                          {getDisplayName(pulse.quotedPulse.author, "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-xs font-semibold text-[var(--foreground)] truncate">
                        {getDisplayName(pulse.quotedPulse.author, "User")}
                      </span>
                      {pulse.quotedPulse.author?.username && (
                        <span className="text-[11px] text-[var(--muted-foreground)] truncate">
                          @{pulse.quotedPulse.author.username}
                        </span>
                      )}
                      <span className="text-[10.5px] text-[var(--muted-foreground)]/75 shrink-0">
                        · {formatShortTime(pulse.quotedPulse.createdAt)}
                      </span>
                    </div>
                    {pulse.quotedPulse.title && (
                      <p className="text-[13px] font-bold text-[var(--foreground)] leading-snug line-clamp-2">
                        {pulse.quotedPulse.title}
                      </p>
                    )}
                    {pulse.quotedPulse.content && (
                      <p className="text-[12.5px] text-[var(--foreground)]/88 leading-relaxed line-clamp-4 whitespace-pre-wrap break-words">
                        <RichText text={pulse.quotedPulse.content} />
                      </p>
                    )}
                    {pulse.quotedPulse.type === "poll" && pulse.quotedPulse.poll?.question && (
                      <p className="text-[12.5px] font-semibold text-[var(--foreground)]/90 flex items-center gap-1.5">
                        <BarChart2 className="size-3.5 text-amber-400 shrink-0" />
                        <span className="line-clamp-2">{pulse.quotedPulse.poll.question}</span>
                      </p>
                    )}
                    <div className="flex items-center gap-2 text-[10px] font-semibold text-[var(--primary)]">
                      <span>#{PULSE_TOPIC_LABELS[pulse.quotedPulse.topic] || "General"}</span>
                    </div>
                  </button>
                ) : (
                  <div className="mt-2 rounded-2xl border border-dashed border-[var(--border)]/70 bg-[var(--surface-2)]/30 px-3 py-2.5 text-xs text-[var(--muted-foreground)] italic">
                    Original Pulse is no longer available.
                  </div>
                ))}

              {/* Interactive Poll */}
              {pulse.type === "poll" && pulse.poll && pollStats && (
                <div className="pt-1 space-y-2">
                  <p className="text-[14.5px] font-semibold text-[var(--foreground)]">
                    {pulse.poll.question}
                  </p>

                  <div className="space-y-1.5">
                    {pulse.poll.options.map((opt, idx) => {
                      const votes = opt.votes?.length || 0;
                      const pct =
                        pollStats.total > 0
                          ? Math.round((votes / pollStats.total) * 100)
                          : 0;
                      const isMyVote = pollStats.myVoteIdx === idx;
                      const showResults = pollStats.myVoteIdx !== -1 || pollStats.expired;

                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleVote(idx)}
                          disabled={pollStats.expired}
                          className={`relative w-full text-left px-3.5 py-2.5 rounded-xl border overflow-hidden transition-all cursor-pointer disabled:cursor-default ${
                            isMyVote
                              ? "border-[var(--primary)] bg-[var(--primary)]/8"
                              : "border-[var(--border)]/75 bg-[var(--surface-2)]/55 hover:border-[var(--primary)]/45"
                          }`}
                        >
                          {showResults && (
                            <span
                              aria-hidden="true"
                              className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                isMyVote ? "bg-[var(--primary)]/22" : "bg-[var(--foreground)]/8"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          )}
                          <span className="relative flex items-center justify-between gap-2 text-[13px]">
                            <span className={`font-medium ${isMyVote ? "text-[var(--foreground)] font-semibold" : "text-[var(--foreground)]/90"}`}>
                              {opt.text}
                              {isMyVote && (
                                <Check className="inline size-3.5 ml-1.5 text-[var(--primary)]" strokeWidth={2.5} />
                              )}
                            </span>
                            {showResults && (
                              <span className="text-[11.5px] font-semibold tabular-nums text-[var(--muted-foreground)] shrink-0">
                                {pct}%
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-[var(--muted-foreground)] pt-0.5">
                    <span>
                      {pollStats.total} {pollStats.total === 1 ? "vote" : "votes"}
                    </span>
                    {pulse.poll.expiresAt && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        {pollStats.expired
                          ? "Poll ended"
                          : `Ends ${new Date(pulse.poll.expiresAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                            })}`}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Action Bar */}
          <div className="flex items-center justify-between pt-3 mt-2 border-t border-[var(--border)]/35">
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => handleToggle("like")}
                className={`inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer transition-colors active:scale-90 ${
                  liked
                    ? "text-rose-500"
                    : "text-[var(--muted-foreground)] hover:text-rose-400"
                }`}
                aria-label="Like Pulse"
              >
                <Heart className={`size-4 ${liked ? "fill-rose-500" : ""}`} />
                <span>{fmtCount(pulse.likes?.length || 0)}</span>
              </button>

              <button
                type="button"
                onClick={toggleReplies}
                className={`inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer transition-colors active:scale-90 ${
                  repliesOpen
                    ? "text-[var(--primary)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--primary)]"
                }`}
                aria-label="Replies"
              >
                <MessageCircle className="size-4" />
                <span>{fmtCount(pulse.replyCount || 0)}</span>
              </button>

              <Popover open={repostMenuOpen} onOpenChange={setRepostMenuOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={`inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer transition-colors active:scale-90 outline-none ${
                      reposted
                        ? "text-emerald-400"
                        : "text-[var(--muted-foreground)] hover:text-emerald-400"
                    }`}
                    aria-label="Repost or quote Pulse"
                  >
                    <Repeat2 className="size-4" />
                    <span>{fmtCount(pulse.reposts?.length || 0)}</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  side="top"
                  className="w-40 p-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xl"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setRepostMenuOpen(false);
                      handleToggle("repost");
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer ${
                      reposted ? "text-emerald-400" : "text-[var(--foreground)]"
                    }`}
                  >
                    <Repeat2 className="size-3.5" />
                    <span>{reposted ? "Undo Repost" : "Repost"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRepostMenuOpen(false);
                      setQuoteOpen(true);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    <Quote className="size-3.5 text-[var(--primary)]" />
                    <span>Quote Pulse</span>
                  </button>
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleToggle("bookmark")}
                className={`cursor-pointer transition-colors active:scale-90 ${
                  bookmarked
                    ? "text-amber-400"
                    : "text-[var(--muted-foreground)] hover:text-amber-400"
                }`}
                aria-label="Save Pulse"
              >
                <Bookmark className={`size-4 ${bookmarked ? "fill-amber-400" : ""}`} />
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer transition-colors active:scale-90"
                aria-label="Share Pulse"
              >
                <Share2 className="size-4" />
              </button>

              {canSummarize && (
                <button
                  type="button"
                  onClick={handleToggleSummary}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-all cursor-pointer active:scale-95 ${
                    summaryOpen
                      ? "bg-[var(--primary)]/18 border-[var(--primary)]/50 text-[var(--primary)]"
                      : "bg-[var(--surface-2)]/70 border-[var(--border)]/70 text-[var(--muted-foreground)] hover:text-[var(--primary)] hover:border-[var(--primary)]/40"
                  }`}
                  title="Summarize with Nova AI"
                  aria-label="Summarize with Nova AI"
                >
                  {summaryLoading ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    <Sparkles className="size-3" />
                  )}
                  <span className="hidden sm:inline">Summary</span>
                </button>
              )}
            </div>
          </div>

          {/* Expandable AI Thread Summary */}
          {summaryOpen && (
            <div className="mt-2.5 rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary)]/8 p-3 space-y-1.5 animate-in fade-in duration-200">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-[var(--primary)]">
                  <Sparkles className="size-3" />
                  Nova AI Summary
                </span>
                <button
                  type="button"
                  onClick={() => setSummaryOpen(false)}
                  className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                  aria-label="Close summary"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              {summaryLoading ? (
                <div className="flex items-center gap-2 py-1 text-xs text-[var(--muted-foreground)]">
                  <Loader2 className="size-3.5 animate-spin text-[var(--primary)]" />
                  <span>Summarizing discussion…</span>
                </div>
              ) : (
                <p className="text-[12.5px] leading-relaxed text-[var(--foreground)]/92 whitespace-pre-wrap break-words">
                  {aiSummary}
                </p>
              )}
            </div>
          )}

          {/* Inline 1-level nested Reply Thread */}
          {repliesOpen && (
            <div className="mt-3 pt-3 border-t border-[var(--border)]/45 space-y-3">
              {repliesLoading ? (
                <div className="flex items-center justify-center py-3 text-xs text-[var(--muted-foreground)] gap-2">
                  <Loader2 className="size-3.5 animate-spin text-[var(--primary)]" />
                  <span>Loading replies…</span>
                </div>
              ) : replies.length === 0 ? (
                <p className="text-[12px] text-[var(--muted-foreground)] py-1">
                  No replies yet. Start the conversation!
                </p>
              ) : (
                <div className="space-y-3">
                  {replies.map((r) => (
                    <div key={r._id}>
                      <ReplyItem
                        reply={r}
                        myId={myId}
                        isPulseOwner={isOwner}
                        onLikeReply={handleLikeReply}
                        onDeleteReply={handleDeleteReply}
                        onReplyClick={(target) => setReplyTarget(target)}
                      />
                      {(r.children || []).map((child) => (
                        <ReplyItem
                          key={child._id}
                          reply={child}
                          myId={myId}
                          isPulseOwner={isOwner}
                          isNested
                          onLikeReply={handleLikeReply}
                          onDeleteReply={handleDeleteReply}
                          onReplyClick={() => {}}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* Reply Input */}
              <form onSubmit={handleSendReply} className="space-y-1.5 pt-1">
                {replyTarget && (
                  <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-[var(--primary)]/10 text-[11px] text-[var(--primary)]">
                    <span>
                      Replying to @{replyTarget.author?.username || "user"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      className="cursor-pointer"
                      aria-label="Cancel nested reply"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                )}
                <div className="relative flex items-center gap-2">
                  <input
                    ref={replyInputRef}
                    type="text"
                    value={replyText}
                    maxLength={1000}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      replyTarget
                        ? `Reply to @${replyTarget.author?.username || "user"}…`
                        : "Write a reply… (@mention, #tag)"
                    }
                    className="flex-1 h-9 px-3.5 rounded-full bg-[var(--surface-2)]/80 border border-[var(--border)]/70 text-[13px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none focus:border-[var(--primary)]/60 focus-visible:!shadow-none"
                    {...replyMention.bindHandlers}
                  />
                  <MentionAutocomplete state={replyMention} placement="top" />
                  <button
                    type="submit"
                    disabled={!replyText.trim() || replySending}
                    className="size-9 rounded-full bg-grad-btn text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 active:scale-95 transition-all"
                    aria-label="Send reply"
                  >
                    {replySending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-3.5" />
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      <SharePulseDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        pulse={pulse}
      />

      <QuotePulseDialog
        open={quoteOpen}
        onOpenChange={setQuoteOpen}
        targetPulse={pulse}
        onCreated={(createdQuote) => {
          onQuoteCreated?.(createdQuote);
          // Optimistically add current user to reposts count on the quoted Pulse
          if (myId && !reposted) {
            onUpdated?.({
              ...pulse,
              reposts: [...(pulse.reposts || []), myId],
            });
          }
        }}
      />
    </article>
  );
};

export default PulseCard;
