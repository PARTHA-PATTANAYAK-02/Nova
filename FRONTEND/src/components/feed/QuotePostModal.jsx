import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useSelector, useDispatch } from "react-redux";
import { Loader2, Sparkles, SendHorizontal } from "lucide-react";
import axios from "axios";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api";
import { setPosts } from "@/redux/postSlice";
import { getDisplayName } from "@/lib/utils";

const QuotePostModal = ({ isOpen, onClose, post }) => {
  const [caption, setCaption] = useState("");
  const [loading, setLoading] = useState(false);
  const { user } = useSelector((store) => store.auth);
  const { posts } = useSelector((store) => store.post);
  const dispatch = useDispatch();

  if (!post) return null;

  const originalAuthor = post.author || {};
  const originalDisplayName = getDisplayName(originalAuthor, "User");
  const collaborators = (post?.collaborators || []).filter(
    (c) =>
      c &&
      (c._id || c).toString() !== (originalAuthor?._id || originalAuthor)?.toString()
  );

  const handleShareQuote = async (e) => {
    e?.preventDefault();
    if (loading) return;

    try {
      setLoading(true);
      const res = await axios.post(
        apiUrl(`/api/v1/post/${post._id}/quote`),
        { caption },
        { withCredentials: true }
      );

      if (res.data?.success) {
        toast.success(res.data.message || "Quote shared! 💬");
        if (res.data.post) {
          dispatch(setPosts([res.data.post, ...(posts || [])]));
        }
        setCaption("");
        onClose();
      } else {
        toast.error("Failed to share quote.");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Error quoting post.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[460px] p-0 rounded-3xl bg-[var(--surface)]/95 border border-[var(--border)] backdrop-blur-xl shadow-2xl overflow-y-auto overflow-x-hidden select-none">
        <DialogHeader className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
          <DialogTitle className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
            <span className="p-1 rounded-lg bg-emerald-500/15 text-emerald-500 dark:text-emerald-400">
              <Sparkles className="size-3.5" />
            </span>
            Quote Post
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleShareQuote} className="p-5 flex flex-col gap-4">
          {/* User input row */}
          <div className="flex items-start gap-3">
            <Avatar className="size-10 rounded-2xl border border-[var(--border)] shrink-0">
              <AvatarImage src={user?.profilePicture} className="object-cover" />
              <AvatarFallback className="bg-[var(--surface-2)] text-[var(--foreground)] font-bold text-xs">
                {user?.fullName?.[0] || user?.username?.[0] || "U"}
              </AvatarFallback>
            </Avatar>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add your thoughts or commentary…"
              maxLength={400}
              rows={3}
              className="flex-1 bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] resize-none outline-none leading-relaxed font-sans"
              autoFocus
            />
          </div>

          {/* Quoted post card preview */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 flex gap-3 overflow-hidden">
            {post.image && (
              <div className="size-16 rounded-xl overflow-hidden bg-black/40 shrink-0 border border-[var(--border)]">
                {post.mediaType === "video" ? (
                  <video src={post.image} className="size-full object-cover" />
                ) : (
                  <img src={post.image} alt="" className="size-full object-cover" />
                )}
              </div>
            )}
            <div className="min-w-0 flex-1 flex flex-col justify-center text-left">
              <div className="flex items-center gap-1.5 flex-wrap">
                {collaborators.length > 0 ? (
                  <div className="relative size-6 shrink-0 select-none mr-0.5">
                    <Avatar className="absolute top-0 left-0 size-4 border border-[var(--surface)] shadow-sm">
                      <AvatarImage src={originalAuthor.profilePicture} />
                      <AvatarFallback className="text-[7px]">U</AvatarFallback>
                    </Avatar>
                    <Avatar className="absolute bottom-0 right-0 size-4 border border-[var(--surface)] shadow-sm">
                      <AvatarImage src={collaborators[0]?.profilePicture} />
                      <AvatarFallback className="text-[7px]">U</AvatarFallback>
                    </Avatar>
                  </div>
                ) : (
                  <Avatar className="size-5 rounded-full">
                    <AvatarImage src={originalAuthor.profilePicture} />
                    <AvatarFallback className="text-[9px]">U</AvatarFallback>
                  </Avatar>
                )}
                <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                  {originalDisplayName}
                </p>
                {collaborators.length > 0 && (
                  <>
                    <span className="text-[11px] text-[var(--muted-foreground)] font-normal">and</span>
                    <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                      {collaborators[0]?.fullName || collaborators[0]?.username}
                    </p>
                    {collaborators.length > 1 && (
                      <span className="text-[10px] text-[var(--muted-foreground)]">
                        +{collaborators.length - 1}
                      </span>
                    )}
                  </>
                )}
                {collaborators.length === 0 && originalAuthor.username && (
                  <span className="text-[11px] text-[var(--muted-foreground)] truncate">
                    @{originalAuthor.username}
                  </span>
                )}
              </div>
              {post.caption && (
                <p className="text-xs text-[var(--foreground)]/75 line-clamp-2 mt-1 leading-snug">
                  {post.caption}
                </p>
              )}
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
            <span className="text-[11px] text-[var(--muted-foreground)]">
              {caption.length}/400
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 rounded-xl bg-grad-btn text-white text-xs font-bold shadow-lg hover:opacity-95 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Sharing…</span>
                  </>
                ) : (
                  <>
                    <SendHorizontal className="size-3.5" />
                    <span>Share Quote</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default QuotePostModal;
