import React, { useCallback, useEffect, useState } from "react";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "sonner";
import { CalendarClock, Loader2, Send, Trash2, X } from "lucide-react";
import { apiUrl } from "@/lib/api";
import { setPosts } from "@/redux/postSlice";
import { useBackButtonClose, useBodyScrollLock } from "@/hooks/useBackButtonClose";

function formatScheduledTime(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  const diffMs = dt.getTime() - Date.now();
  const dateLabel = dt.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  if (diffMs <= 0) return `${dateLabel} · Publishing soon`;
  const mins = Math.ceil(diffMs / 60000);
  if (mins < 60) return `${dateLabel} · in ${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${dateLabel} · in ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${dateLabel} · in ${days}d`;
}

const ScheduledPostsModal = ({ isOpen, onClose }) => {
  const dispatch = useDispatch();
  const { posts } = useSelector((s) => s.post || {});
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);

  useBackButtonClose(Boolean(isOpen), onClose);
  useBodyScrollLock(Boolean(isOpen));

  const loadScheduled = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(apiUrl("/api/v1/post/scheduled"), {
        withCredentials: true,
      });
      if (res.data?.success) {
        setItems(Array.isArray(res.data.posts) ? res.data.posts : []);
      }
    } catch {
      toast.error("Couldn't load scheduled posts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) loadScheduled();
  }, [isOpen, loadScheduled]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const handlePublishNow = async (postId) => {
    if (busyId) return;
    setBusyId(postId);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/post/${postId}/publish-now`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success && res.data.post) {
        setItems((prev) => prev.filter((p) => p._id !== postId));
        dispatch(setPosts([res.data.post, ...(posts || [])]));
        toast.success("Post published live!");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't publish post.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (postId) => {
    if (busyId) return;
    setBusyId(postId);
    try {
      await axios.delete(apiUrl(`/api/v1/post/delete/${postId}`), {
        withCredentials: true,
      });
      setItems((prev) => prev.filter((p) => p._id !== postId));
      toast.success("Scheduled post cancelled.");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Couldn't cancel scheduled post.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="scheduled-bg"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[10050] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label="Scheduled Posts"
        >
          <motion.div
            key="scheduled-modal"
            initial={{ opacity: 0, scale: 0.93, y: 18 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: { type: "spring", stiffness: 400, damping: 30, mass: 0.8 },
            }}
            exit={{
              opacity: 0,
              scale: 0.95,
              y: 12,
              transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[82dvh] flex flex-col rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]/60 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/25 flex items-center justify-center text-[var(--primary)]">
                  <CalendarClock className="size-4.5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold leading-tight">
                    Scheduled Posts
                  </h2>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Auto-publishes right on time
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="size-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 scroll-hide">
              {loading ? (
                <div className="py-12 flex items-center justify-center text-[var(--muted-foreground)] gap-2 text-xs">
                  <Loader2 className="size-4 animate-spin text-[var(--primary)]" />
                  <span>Loading scheduled posts…</span>
                </div>
              ) : items.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <CalendarClock className="size-8 mx-auto text-[var(--muted-foreground)]/50" />
                  <p className="text-sm font-semibold">No scheduled posts yet</p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Turn on &quot;Schedule Post&quot; inside Create Post to publish later.
                  </p>
                </div>
              ) : (
                items.map((item) => {
                  const isBusy = busyId === item._id;
                  return (
                    <div
                      key={item._id}
                      className="flex items-start gap-3 p-3 rounded-2xl bg-[var(--surface-2)]/55 border border-[var(--border)]"
                    >
                      {item.image && (
                        <div className="size-16 rounded-xl overflow-hidden bg-black/40 border border-[var(--border)] shrink-0">
                          {item.mediaType === "video" ||
                          item.image.includes("/video/") ? (
                            <video
                              src={item.image}
                              className="size-full object-cover"
                              muted
                              playsInline
                            />
                          ) : (
                            <img
                              src={item.image}
                              alt="Scheduled post"
                              className="size-full object-cover"
                            />
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="text-xs font-medium text-[var(--foreground)] line-clamp-2">
                          {item.caption || "Untitled post"}
                        </p>
                        <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)]">
                          <CalendarClock className="size-3" />
                          <span>{formatScheduledTime(item.scheduledFor)}</span>
                        </p>
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handlePublishNow(item._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-grad-btn text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              <Send className="size-3" />
                            )}
                            <span>Publish Now</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCancel(item._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-400 text-[11px] font-semibold hover:bg-rose-500/20 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="size-3" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ScheduledPostsModal;
