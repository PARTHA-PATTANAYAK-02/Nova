import React, { useSyncExternalStore } from "react";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  PencilLine,
  RotateCcw,
  UploadCloud,
  X,
} from "lucide-react";
import {
  dismissUpload,
  getUploadSnapshot,
  reopenUploadForEdit,
  retryUpload,
  subscribeUploads,
  toggleUploadMinimized,
} from "@/lib/uploadManager";

const RING_RADIUS = 17;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const BackgroundUploadPill = () => {
  const { tasks, minimized } = useSyncExternalStore(
    subscribeUploads,
    getUploadSnapshot,
    getUploadSnapshot
  );

  const bgTasks = (tasks || []).filter((t) => t.backgrounded);
  if (bgTasks.length === 0) return null;

  const activeTask = bgTasks[0];
  const pct = Math.max(0, Math.min(100, activeTask.progress || 0));
  const strokeOffset = RING_CIRCUMFERENCE - (pct / 100) * RING_CIRCUMFERENCE;

  const isUploading = activeTask.status === "uploading";
  const isProcessing = activeTask.status === "processing";
  const isDone = activeTask.status === "done";
  const isError = activeTask.status === "error";

  const titleText = isDone
    ? activeTask.isScheduled
      ? "Post scheduled!"
      : "Posted!"
    : isError
      ? "Upload failed"
      : isProcessing
        ? "Finishing up…"
        : `Uploading ${pct}%`;

  const subtitleText = isDone
    ? activeTask.itemCount > 1
      ? `${activeTask.itemCount} items live`
      : "Your post is live"
    : isError
      ? activeTask.errorMessage || "Tap retry to try again"
      : isProcessing
        ? "Saving to Nova"
        : activeTask.itemCount > 1
          ? `${activeTask.itemCount} items · keeping full quality`
          : "Original quality";

  return (
    <div
      className="fixed z-[10050] pointer-events-none top-3 left-3 right-3 md:top-auto md:right-auto md:bottom-5 md:left-[284px]"
      aria-live="polite"
    >
      <AnimatePresence mode="wait">
        {minimized ? (
          /* ── Minimized compact circular progress chip ── */
          <motion.button
            key="upload-pill-mini"
            type="button"
            onClick={toggleUploadMinimized}
            initial={{ opacity: 0, scale: 0.75, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.75, y: 8 }}
            transition={{ type: "spring", stiffness: 420, damping: 28 }}
            aria-label="Expand upload progress"
            title={titleText}
            className="pointer-events-auto relative size-11 rounded-full bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--border)] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.45)] flex items-center justify-center cursor-pointer active:scale-95 transition-transform max-md:ml-auto"
          >
            <svg
              className="absolute inset-0 -rotate-90 size-full p-0.5"
              viewBox="0 0 40 40"
              aria-hidden="true"
            >
              <circle
                cx="20"
                cy="20"
                r={RING_RADIUS}
                fill="none"
                stroke="var(--border)"
                strokeWidth="2.5"
              />
              <circle
                cx="20"
                cy="20"
                r={RING_RADIUS}
                fill="none"
                stroke={
                  isError
                    ? "#f43f5e"
                    : isDone
                      ? "#10b981"
                      : "var(--primary)"
                }
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={isProcessing ? RING_CIRCUMFERENCE * 0.25 : strokeOffset}
                className={`transition-[stroke-dashoffset] duration-200 ease-out ${
                  isProcessing ? "origin-center animate-spin" : ""
                }`}
              />
            </svg>
            <span className="relative text-[10px] font-bold tabular-nums text-[var(--foreground)] leading-none">
              {isDone ? (
                <CheckCircle2 className="size-4 text-emerald-500" />
              ) : isError ? (
                <AlertCircle className="size-4 text-rose-500" />
              ) : isProcessing ? (
                <Loader2 className="size-3.5 animate-spin text-[var(--primary)]" />
              ) : (
                `${pct}%`
              )}
            </span>
          </motion.button>
        ) : (
          /* ── Expanded floating background upload pill ── */
          <motion.div
            key="upload-pill-expanded"
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className="pointer-events-auto w-full md:w-[290px] rounded-2xl bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--border)] shadow-[0_18px_46px_-14px_rgba(0,0,0,0.48),0_4px_16px_-8px_var(--glow)] overflow-hidden"
          >
            <div className="flex items-center gap-2.5 px-3 py-2.5">
              {/* Thumbnail or status badge */}
              <div className="relative size-9 shrink-0 rounded-xl overflow-hidden bg-[var(--surface-2)] border border-[var(--border)]/70 flex items-center justify-center">
                {activeTask.thumbUrl ? (
                  <img
                    src={activeTask.thumbUrl}
                    alt=""
                    className={`size-full object-cover ${isError ? "opacity-60" : ""}`}
                  />
                ) : (
                  <UploadCloud className="size-4 text-[var(--primary)]" />
                )}

                {isDone && (
                  <span className="absolute inset-0 bg-emerald-500/75 flex items-center justify-center">
                    <CheckCircle2 className="size-4 text-white" strokeWidth={2.5} />
                  </span>
                )}
                {isError && (
                  <span className="absolute inset-0 bg-rose-500/75 flex items-center justify-center">
                    <AlertCircle className="size-4 text-white" strokeWidth={2.5} />
                  </span>
                )}
              </div>

              {/* Text + Queue count */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-[12.5px] font-semibold text-[var(--foreground)] truncate leading-tight">
                    {titleText}
                  </p>
                  {bgTasks.length > 1 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-[var(--primary)]/15 text-[var(--primary)] leading-none shrink-0">
                      +{bgTasks.length - 1}
                    </span>
                  )}
                </div>
                <p
                  className={`text-[10.5px] mt-0.5 leading-snug ${
                    isError
                      ? "text-rose-400/95 line-clamp-2"
                      : "text-[var(--muted-foreground)] truncate"
                  }`}
                >
                  {subtitleText}
                </p>
              </div>

              {/* Controls */}
              <div className="flex items-center gap-1 shrink-0">
                {isError && (
                  <>
                    <button
                      type="button"
                      onClick={() => reopenUploadForEdit(activeTask.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-grad-btn text-white text-[10.5px] font-semibold cursor-pointer shadow-sm active:scale-95 transition-all"
                      aria-label="Edit and fix post"
                      title="Open post to fix and re-share"
                    >
                      <PencilLine className="size-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => retryUpload(activeTask.id)}
                      className="size-7 rounded-lg flex items-center justify-center bg-[var(--surface-2)] hover:bg-[var(--primary)]/20 text-[var(--primary)] cursor-pointer transition-colors"
                      aria-label="Retry upload"
                      title="Retry"
                    >
                      <RotateCcw className="size-3.5" />
                    </button>
                  </>
                )}

                {(isUploading || isProcessing) && (
                  <button
                    type="button"
                    onClick={toggleUploadMinimized}
                    className="size-7 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer transition-colors"
                    aria-label="Minimize upload progress"
                    title="Minimize"
                  >
                    <ChevronDown className="size-4" />
                  </button>
                )}

                {(isError || isDone) && (
                  <button
                    type="button"
                    onClick={() => dismissUpload(activeTask.id)}
                    className="size-7 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] cursor-pointer transition-colors"
                    aria-label="Dismiss upload status"
                    title="Dismiss"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Thin Live Progress Bar */}
            <div className="h-[3px] w-full bg-[var(--surface-2)] overflow-hidden">
              <div
                className={`h-full transition-[width] duration-200 ease-out ${
                  isError
                    ? "bg-rose-500"
                    : isDone
                      ? "bg-emerald-500"
                      : isProcessing
                        ? "bg-grad-btn animate-pulse"
                        : "bg-grad-btn"
                }`}
                style={{ width: `${isError ? 100 : isProcessing || isDone ? 100 : pct}%` }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default BackgroundUploadPill;
