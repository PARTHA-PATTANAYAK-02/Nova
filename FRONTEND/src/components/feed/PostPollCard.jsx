import React, { useMemo, useState } from "react";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { motion } from "framer-motion";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import { BarChart2, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { apiUrl } from "@/lib/api";
import { updatePost } from "@/redux/postSlice";

function formatPollTimeLeft(expiresAt) {
  if (!expiresAt) return "Open poll";
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return "Final results";
  const mins = Math.ceil(diffMs / 60000);
  if (mins < 60) return `${mins}m left`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h left`;
  const days = Math.floor(hrs / 24);
  return `${days}d left`;
}

const PostPollCard = ({ post, className = "" }) => {
  const dispatch = useDispatch();
  const { user } = useSelector((s) => s.auth || {});
  const [votingIdx, setVotingIdx] = useState(null);

  const poll = post?.poll;
  const options = useMemo(
    () => (Array.isArray(poll?.options) ? poll.options : []),
    [poll?.options]
  );

  const userId = user?._id?.toString();

  const { userVoteIdx, totalVotes, maxVotes, isExpired, timeLabel } = useMemo(() => {
    let voteIdx = -1;
    let total = 0;
    let max = 0;

    options.forEach((opt, idx) => {
      const votes = Array.isArray(opt?.votes) ? opt.votes : [];
      total += votes.length;
      if (votes.length > max) max = votes.length;
      if (userId && votes.some((v) => (v?._id || v)?.toString() === userId)) {
        voteIdx = idx;
      }
    });

    const expired = poll?.expiresAt ? Date.now() > new Date(poll.expiresAt).getTime() : false;
    return {
      userVoteIdx: voteIdx,
      totalVotes: total,
      maxVotes: max,
      isExpired: expired,
      timeLabel: formatPollTimeLeft(poll?.expiresAt),
    };
  }, [options, poll?.expiresAt, userId]);

  if (!poll || options.length < 2) return null;

  const hasVoted = userVoteIdx !== -1;
  const showResults = hasVoted || isExpired;

  const handleVote = async (idx) => {
    if (showResults || votingIdx !== null || !post?._id) return;
    if (!userId) {
      toast.error("Please log in to vote.");
      return;
    }

    setVotingIdx(idx);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/post/${post._id}/poll/vote`),
        { optionIndex: idx },
        { withCredentials: true }
      );
      if (res.data?.success && res.data.poll) {
        dispatch(updatePost({ ...post, poll: res.data.poll }));
        toast.success("Vote recorded!");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Unable to record your vote.");
    } finally {
      setVotingIdx(null);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5 space-y-2.5 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <BarChart2 className="size-3.5 text-[var(--primary)] shrink-0" />
          <p className="text-xs sm:text-[13px] font-semibold text-[var(--foreground)] leading-snug">
            {poll.question?.trim() || "Poll"}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--muted-foreground)] shrink-0">
          <Clock className="size-3" />
          {timeLabel}
        </span>
      </div>

      {/* Options */}
      <div className="space-y-2">
        {options.map((opt, idx) => {
          const count = Array.isArray(opt?.votes) ? opt.votes.length : 0;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const isMine = idx === userVoteIdx;
          const isLeading = showResults && totalVotes > 0 && count === maxVotes;
          const isBusy = votingIdx === idx;

          if (!showResults) {
            return (
              <button
                key={opt._id || idx}
                type="button"
                disabled={votingIdx !== null}
                onClick={() => handleVote(idx)}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)]/60 hover:bg-[var(--primary)]/5 text-xs sm:text-[13px] font-medium text-[var(--foreground)] transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60 text-left"
              >
                <span className="truncate">{opt.text}</span>
                {isBusy && (
                  <Loader2 className="size-3.5 animate-spin text-[var(--primary)] shrink-0" />
                )}
              </button>
            );
          }

          return (
            <div
              key={opt._id || idx}
              className={`relative overflow-hidden rounded-xl border bg-[var(--surface)] px-3.5 py-2.5 ${
                isMine
                  ? "border-[var(--primary)]/60"
                  : "border-[var(--border)]"
              }`}
            >
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className={`absolute inset-y-0 left-0 pointer-events-none ${
                  isMine || isLeading
                    ? "bg-[var(--primary)]/18"
                    : "bg-[var(--foreground)]/8"
                }`}
              />
              <div className="relative z-10 flex items-center justify-between gap-2 text-xs sm:text-[13px]">
                <span className="flex items-center gap-1.5 min-w-0 font-medium text-[var(--foreground)]">
                  {isMine && (
                    <CheckCircle2 className="size-3.5 text-[var(--primary)] shrink-0" />
                  )}
                  <span className="truncate">{opt.text}</span>
                </span>
                <span
                  className={`tabular-nums font-bold shrink-0 ${
                    isMine || isLeading
                      ? "text-[var(--primary)]"
                      : "text-[var(--muted-foreground)]"
                  }`}
                >
                  {pct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer count */}
      <div className="flex items-center justify-between text-[11px] text-[var(--muted-foreground)] pt-0.5">
        <span className="tabular-nums font-medium">
          {totalVotes} {totalVotes === 1 ? "vote" : "votes"}
        </span>
        {hasVoted && <span>Your vote is locked</span>}
      </div>
    </div>
  );
};

export default PostPollCard;
