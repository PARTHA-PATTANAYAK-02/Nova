import React, { useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { EyeOff, Loader2, MessageSquareHeart, Send, User } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { apiUrl } from "@/lib/api";
import { getDisplayName, getErrorMessage } from "@/lib/utils";

const AskUserDialog = ({ open, onOpenChange, targetUser }) => {
  const [question, setQuestion] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const trimmed = question.trim();
    if (!targetUser?._id || trimmed.length < 3 || sending) {
      if (trimmed.length < 3) toast.info("Write a question first.");
      return;
    }

    setSending(true);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/ask/${targetUser._id}`),
        { question: trimmed, isAnonymous },
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success(res.data.message);
        setQuestion("");
        setIsAnonymous(true);
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to send question."));
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-4 sm:p-5 gap-3 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--foreground)]">
            <span className="size-8 rounded-xl bg-pink-500/15 text-pink-400 flex items-center justify-center">
              <MessageSquareHeart className="size-4" />
            </span>
            Ask @{targetUser?.username || "user"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Target Banner */}
          <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-gradient-to-r from-pink-500/12 via-purple-500/10 to-indigo-500/10 border border-pink-500/20">
            <Avatar className="size-9 ring-1 ring-white/15 shrink-0">
              <AvatarImage src={targetUser?.profilePicture} />
              <AvatarFallback className="text-xs font-bold">
                {getDisplayName(targetUser, "U").charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--foreground)] truncate">
                {getDisplayName(targetUser, "User")}
              </p>
              <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                Send a fun question, opinion, or AMA prompt!
              </p>
            </div>
          </div>

          {/* Anonymous / Public Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--surface-2)]/80 border border-[var(--border)]/60">
            <button
              type="button"
              onClick={() => setIsAnonymous(true)}
              className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                isAnonymous
                  ? "bg-pink-500 text-white shadow-sm"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              <EyeOff className="size-3.5" />
              Anonymous
            </button>
            <button
              type="button"
              onClick={() => setIsAnonymous(false)}
              className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                !isAnonymous
                  ? "bg-[var(--primary)] text-white shadow-sm"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              <User className="size-3.5" />
              Show my name
            </button>
          </div>

          <div className="space-y-1">
            <textarea
              rows={3}
              maxLength={300}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                isAnonymous
                  ? "Ask anything anonymously… your name stays completely hidden!"
                  : "Ask a question…"
              }
              className="w-full px-3 py-2.5 rounded-2xl bg-[var(--surface-2)]/80 border border-[var(--border)]/75 text-[14px] text-[var(--foreground)] outline-none focus:border-pink-400/60 resize-none"
            />
            <p className="text-[10.5px] text-right text-[var(--muted-foreground)] tabular-nums">
              {question.length}/300
            </p>
          </div>

          <button
            type="submit"
            disabled={sending || question.trim().length < 3}
            className="w-full h-10 rounded-full bg-grad-btn text-white text-xs font-bold shadow-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-45 inline-flex items-center justify-center gap-1.5"
          >
            {sending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <>
                <Send className="size-3.5" />
                <span>{isAnonymous ? "Send Anonymously" : "Send Question"}</span>
              </>
            )}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AskUserDialog;
