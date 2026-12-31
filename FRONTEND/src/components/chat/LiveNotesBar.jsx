import React, { useCallback, useEffect, useMemo, useState } from "react";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import axios from "axios";
import { toast } from "sonner";
import { Loader2, Plus, Send, Trash2, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { apiUrl } from "@/lib/api";
import { getDisplayName } from "@/lib/utils";
import { getSocketInstance } from "@/redux/socketSlice";
import { useBackButtonClose, useBodyScrollLock } from "@/hooks/useBackButtonClose";

const QUICK_EMOJIS = ["☕", "🎧", "✨", "💻", "🔥", "😴", "😊", "🚀"];
const QUICK_IDEAS = ["Coding late", "Listening to music", "Anyone free?"];

function formatTimeLeft(expiresAt) {
  if (!expiresAt) return "";
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return "Expired";
  const hrs = Math.floor(diffMs / 3600000);
  if (hrs >= 1) return `${hrs}h left`;
  const mins = Math.max(1, Math.ceil(diffMs / 60000));
  return `${mins}m left`;
}

const LiveNotesBar = ({ user, onOpenChat }) => {
  const [notes, setNotes] = useState([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [viewingNote, setViewingNote] = useState(null);

  const [draftText, setDraftText] = useState("");
  const [draftEmoji, setDraftEmoji] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [replyText, setReplyText] = useState("");
  const [replying, setReplying] = useState(false);

  useBackButtonClose(composerOpen, () => setComposerOpen(false));
  useBackButtonClose(Boolean(viewingNote), () => setViewingNote(null));
  useBodyScrollLock(Boolean(composerOpen || viewingNote));

  const userId = user?._id?.toString();

  const fetchNotes = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await axios.get(apiUrl("/api/v1/note"), {
        withCredentials: true,
      });
      if (res.data?.success && Array.isArray(res.data.notes)) {
        setNotes(res.data.notes);
      }
    } catch {
      // silent — notes bar is optional enhancement
    }
  }, [userId]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  // Real-time Socket.IO sync
  useEffect(() => {
    const socket = getSocketInstance();
    if (!socket) return undefined;

    const handleNoteUpdated = (incoming) => {
      if (!incoming?._id || !incoming?.author) return;
      const authorId = String(incoming.author?._id || incoming.author);
      setNotes((prev) => {
        const filtered = prev.filter(
          (n) => String(n.author?._id || n.author) !== authorId
        );
        const next = [incoming, ...filtered];
        next.sort((a, b) => {
          const aMine = String(a.author?._id || a.author) === userId ? 1 : 0;
          const bMine = String(b.author?._id || b.author) === userId ? 1 : 0;
          return bMine - aMine;
        });
        return next;
      });
    };

    const handleNoteDeleted = ({ authorId } = {}) => {
      if (!authorId) return;
      setNotes((prev) =>
        prev.filter((n) => String(n.author?._id || n.author) !== String(authorId))
      );
      setViewingNote((prev) =>
        prev && String(prev.author?._id || prev.author) === String(authorId)
          ? null
          : prev
      );
    };

    socket.on("noteUpdated", handleNoteUpdated);
    socket.on("noteDeleted", handleNoteDeleted);
    return () => {
      socket.off("noteUpdated", handleNoteUpdated);
      socket.off("noteDeleted", handleNoteDeleted);
    };
  }, [userId]);

  // Esc key closes active note modal
  useEffect(() => {
    if (!composerOpen && !viewingNote) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setComposerOpen(false);
        setViewingNote(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [composerOpen, viewingNote]);

  const myNote = useMemo(
    () => notes.find((n) => String(n.author?._id || n.author) === userId) || null,
    [notes, userId]
  );

  const friendNotes = useMemo(
    () => notes.filter((n) => String(n.author?._id || n.author) !== userId),
    [notes, userId]
  );

  if (!userId) return null;

  const openMyComposer = () => {
    setDraftText(myNote?.text || "");
    setDraftEmoji(myNote?.emoji || "");
    setComposerOpen(true);
  };

  const handleSaveNote = async () => {
    const clean = draftText.trim();
    if (!clean || saving) return;

    setSaving(true);
    try {
      const res = await axios.post(
        apiUrl("/api/v1/note"),
        { text: clean, emoji: draftEmoji },
        { withCredentials: true }
      );
      if (res.data?.success && res.data.note) {
        setNotes((prev) => {
          const others = prev.filter(
            (n) => String(n.author?._id || n.author) !== userId
          );
          return [res.data.note, ...others];
        });
        toast.success("Note shared for 24h!");
        setComposerOpen(false);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Unable to share note.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await axios.delete(apiUrl("/api/v1/note"), { withCredentials: true });
      setNotes((prev) =>
        prev.filter((n) => String(n.author?._id || n.author) !== userId)
      );
      toast.success("Note removed.");
      setComposerOpen(false);
    } catch {
      toast.error("Unable to delete note.");
    } finally {
      setDeleting(false);
    }
  };

  const handleSendNoteReply = async () => {
    const targetAuthor = viewingNote?.author;
    const cleanReply = replyText.trim();
    if (!targetAuthor?._id || !cleanReply || replying) return;

    setReplying(true);
    try {
      const noteSnippet = `${viewingNote.emoji ? `${viewingNote.emoji} ` : ""}${viewingNote.text}`;
      const messageText = `💭 Replied to note "${noteSnippet}":\n${cleanReply}`;
      const res = await axios.post(
        apiUrl(`/api/v1/message/send/${targetAuthor._id}`),
        { textMessage: messageText },
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success(`Replied to ${getDisplayName(targetAuthor)}!`);
        setReplyText("");
        setViewingNote(null);
        onOpenChat?.(targetAuthor);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Unable to send reply.");
    } finally {
      setReplying(false);
    }
  };

  const myInitial = getDisplayName(user, "Y").charAt(0).toUpperCase();

  return (
    <>
      {/* ── HORIZONTAL LIVE NOTES STRIP ── */}
      <div className="px-3 pt-2 pb-1.5 border-b border-[var(--border)]/45 shrink-0">
        <div className="flex items-end gap-3 overflow-x-auto scroll-hide pt-6 pb-1">
          {/* Own Note */}
          <button
            type="button"
            onClick={openMyComposer}
            className="relative flex flex-col items-center shrink-0 w-[62px] group cursor-pointer outline-none"
          >
            {/* Floating thought bubble */}
            <div
              className={`absolute -top-6 left-1/2 -translate-x-1/2 max-w-[74px] px-2 py-0.5 rounded-xl text-[9.5px] leading-tight font-medium border shadow-sm truncate transition-all group-hover:-translate-y-0.5 ${
                myNote
                  ? "bg-[var(--surface-2)] border-[var(--primary)]/40 text-[var(--foreground)]"
                  : "bg-[var(--surface-2)]/90 border-[var(--border)] text-[var(--muted-foreground)]"
              }`}
              title={myNote ? `${myNote.emoji ? `${myNote.emoji} ` : ""}${myNote.text}` : "Share a note"}
            >
              {myNote ? (
                <span>
                  {myNote.emoji ? `${myNote.emoji} ` : ""}
                  {myNote.text}
                </span>
              ) : (
                <span>+ Note</span>
              )}
            </div>
            {/* Tiny bubble tail dot */}
            <span className="absolute -top-[5px] left-1/2 translate-x-1.5 size-1.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)]" />

            <div className="relative">
              <Avatar className={`size-11 ring-2 transition-all ${myNote ? "ring-[var(--primary)]" : "ring-[var(--border)] group-hover:ring-[var(--primary)]/50"}`}>
                <AvatarImage src={user?.profilePicture} />
                <AvatarFallback className="text-xs font-bold">{myInitial}</AvatarFallback>
              </Avatar>
              <span className="absolute -bottom-0.5 -right-0.5 size-4 rounded-full bg-[var(--primary)] text-white flex items-center justify-center ring-2 ring-[var(--surface)]">
                <Plus className="size-2.5" strokeWidth={3} />
              </span>
            </div>
            <span className="text-[10.5px] font-medium text-[var(--muted-foreground)] truncate max-w-full mt-1">
              Your note
            </span>
          </button>

          {/* Friends' Notes */}
          {friendNotes.map((note) => {
            const author = note.author || {};
            const name = getDisplayName(author, "User").split(" ")[0];
            return (
              <button
                key={note._id}
                type="button"
                onClick={() => {
                  setReplyText("");
                  setViewingNote(note);
                }}
                className="relative flex flex-col items-center shrink-0 w-[62px] group cursor-pointer outline-none"
              >
                <div
                  className="absolute -top-6 left-1/2 -translate-x-1/2 max-w-[74px] px-2 py-0.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[9.5px] leading-tight font-medium text-[var(--foreground)] shadow-sm truncate transition-all group-hover:-translate-y-0.5 group-hover:border-[var(--primary)]/50"
                  title={`${note.emoji ? `${note.emoji} ` : ""}${note.text}`}
                >
                  {note.emoji ? `${note.emoji} ` : ""}
                  {note.text}
                </div>
                <span className="absolute -top-[5px] left-1/2 translate-x-1.5 size-1.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)]" />

                <Avatar className="size-11 ring-2 ring-[var(--primary)]/45 group-hover:ring-[var(--primary)] transition-all">
                  <AvatarImage src={author.profilePicture} />
                  <AvatarFallback className="text-xs font-bold">
                    {name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="text-[10.5px] font-medium text-[var(--foreground)]/85 truncate max-w-full mt-1">
                  {name}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── COMPOSER MODAL (CREATE / EDIT / DELETE MY NOTE) ── */}
      <AnimatePresence>
        {composerOpen && (
          <motion.div
            key="note-composer-bg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setComposerOpen(false)}
            className="fixed inset-0 z-[10060] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          >
            <motion.div
              key="note-composer-card"
              initial={{ opacity: 0, scale: 0.9, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold">
                    {myNote ? "Edit your note" : "Share a live note"}
                  </h3>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Visible to friends for 24 hours
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="size-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Live preview bubble */}
              <div className="flex flex-col items-center pt-1">
                <div className="px-3.5 py-2 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium max-w-full break-words text-center min-h-[34px] flex items-center justify-center">
                  {draftText.trim() || draftEmoji ? (
                    <span>
                      {draftEmoji ? `${draftEmoji} ` : ""}
                      {draftText.trim() || "Your thought…"}
                    </span>
                  ) : (
                    <span className="text-[var(--muted-foreground)]">Share a thought…</span>
                  )}
                </div>
                <span className="size-2 rounded-full bg-[var(--surface-2)] border border-[var(--border)] -mt-1 ml-6" />
                <Avatar className="size-12 mt-1 ring-2 ring-[var(--primary)]/50">
                  <AvatarImage src={user?.profilePicture} />
                  <AvatarFallback>{myInitial}</AvatarFallback>
                </Avatar>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--muted-foreground)] px-1">
                  <span>Your note</span>
                  <span className="tabular-nums">{draftText.length}/60</span>
                </div>
                <input
                  type="text"
                  maxLength={60}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveNote();
                  }}
                  placeholder="What's on your mind?"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              {/* Mood emoji chips */}
              <div className="flex items-center justify-between gap-1">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setDraftEmoji((prev) => (prev === em ? "" : em))}
                    className={`size-8 rounded-full text-sm flex items-center justify-center border transition-all cursor-pointer ${
                      draftEmoji === em
                        ? "bg-[var(--primary)]/20 border-[var(--primary)] scale-110"
                        : "bg-[var(--surface-2)] border-transparent hover:border-[var(--border)]"
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              {/* Quick idea chips */}
              <div className="flex flex-wrap gap-1.5">
                {QUICK_IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setDraftText(idea)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--surface-2)] border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:border-[var(--primary)]/40 cursor-pointer transition-colors"
                  >
                    {idea}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                {myNote && (
                  <button
                    type="button"
                    onClick={handleDeleteNote}
                    disabled={deleting || saving}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-semibold hover:bg-rose-500/20 cursor-pointer disabled:opacity-50"
                  >
                    {deleting ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                    <span>Delete</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSaveNote}
                  disabled={!draftText.trim() || saving || deleting}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-grad-btn text-white text-xs font-semibold shadow-md hover:opacity-95 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Send className="size-3.5" />
                  )}
                  <span>{myNote ? "Update Note" : "Share Note"}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── VIEW FRIEND NOTE + QUICK REPLY MODAL ── */}
      <AnimatePresence>
        {viewingNote && (
          <motion.div
            key="note-viewer-bg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setViewingNote(null)}
            className="fixed inset-0 z-[10060] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          >
            <motion.div
              key="note-viewer-card"
              initial={{ opacity: 0, scale: 0.9, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar className="size-9 ring-1 ring-[var(--border)]">
                    <AvatarImage src={viewingNote.author?.profilePicture} />
                    <AvatarFallback>
                      {getDisplayName(viewingNote.author, "U").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">
                      {getDisplayName(viewingNote.author)}
                    </p>
                    <p className="text-[10.5px] text-[var(--muted-foreground)]">
                      {formatTimeLeft(viewingNote.expiresAt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingNote(null)}
                  className="size-7 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-center text-sm font-medium break-words">
                {viewingNote.emoji ? `${viewingNote.emoji} ` : ""}
                {viewingNote.text}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSendNoteReply();
                  }}
                  placeholder={`Reply to ${getDisplayName(viewingNote.author, "user").split(" ")[0]}…`}
                  className="flex-1 min-w-0 px-3 py-2 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
                <button
                  type="button"
                  onClick={handleSendNoteReply}
                  disabled={!replyText.trim() || replying}
                  aria-label="Send reply"
                  className="size-9 rounded-full bg-grad-btn text-white flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer active:scale-95 transition-all"
                >
                  {replying ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default LiveNotesBar;
