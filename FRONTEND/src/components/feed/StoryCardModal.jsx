import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  Download,
  Loader2,
  QrCode,
  Share2,
  Sparkles,
  Type,
  BarChart2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useBackButtonClose, useBodyScrollLock } from "@/hooks/useBackButtonClose";
import {
  canvasToPngBlob,
  getPostMediaItems,
  getStoryCardPresets,
  renderProfileCardToCanvas,
  renderStoryCardToCanvas,
} from "@/lib/storyCardRenderer";

const StoryCardModal = ({ isOpen, onClose, post, profile, postUrl }) => {
  const isProfile = Boolean(profile && !post);
  const targetEntity = isProfile ? profile : post;
  const targetId = targetEntity?._id;
  const canvasRef = useRef(null);
  const presets = useMemo(() => (isOpen ? getStoryCardPresets() : []), [isOpen]);

  const [presetId, setPresetId] = useState("theme");
  const [aspect, setAspect] = useState("story"); // "story" | "portrait"
  const [showCaption, setShowCaption] = useState(true);
  const [showStats, setShowStats] = useState(true);
  const [showQr, setShowQr] = useState(true);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [busyAction, setBusyAction] = useState(null); // "download" | "share" | "copy"
  const [copiedImg, setCopiedImg] = useState(false);

  useBackButtonClose(Boolean(isOpen), onClose);
  useBodyScrollLock(Boolean(isOpen));

  const mediaItems = useMemo(() => (isProfile ? [] : getPostMediaItems(post)), [isProfile, post]);
  const activePreset = useMemo(
    () => presets.find((p) => p.id === presetId) || presets[0],
    [presets, presetId]
  );

  // Reset slide index when opening a different post/profile
  useEffect(() => {
    if (isOpen) {
      setMediaIndex(0);
      setCopiedImg(false);
    }
  }, [isOpen, targetId]);

  // Escape key close
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  // Re-render card canvas whenever options change
  useEffect(() => {
    if (!isOpen || !targetEntity || !activePreset || !canvasRef.current) return;
    let cancelled = false;

    const draw = async () => {
      setRendering(true);
      try {
        if (isProfile) {
          await renderProfileCardToCanvas(canvasRef.current, {
            profile,
            preset: activePreset,
            aspect,
            showCaption,
            showStats,
            showQr,
            postUrl,
          });
        } else {
          await renderStoryCardToCanvas(canvasRef.current, {
            post,
            preset: activePreset,
            aspect,
            showCaption,
            showStats,
            showQr,
            mediaIndex,
            postUrl,
          });
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Story card render error:", err);
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    draw();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isProfile, targetEntity, post, profile, activePreset, aspect, showCaption, showStats, showQr, mediaIndex, postUrl]);

  const safeHandle = (
    isProfile
      ? profile?.username || "nova-profile"
      : post?.author?.username || "nova-post"
  ).replace(/[^a-zA-Z0-9_-]/g, "");
  const fileName = isProfile
    ? `nova-profile-${aspect}-${safeHandle}.png`
    : `nova-${aspect}-${safeHandle}.png`;

  const handleDownload = async () => {
    if (!canvasRef.current || busyAction) return;
    setBusyAction("download");
    try {
      const blob = await canvasToPngBlob(canvasRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast.success("Story card saved as PNG!");
    } catch {
      toast.error("Couldn't export image. Try another preset or slide.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleShare = async () => {
    if (!canvasRef.current || busyAction) return;
    setBusyAction("share");
    try {
      const blob = await canvasToPngBlob(canvasRef.current);
      const file = new File([blob], fileName, { type: "image/png" });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: isProfile
            ? `${profile?.fullName || safeHandle} (@${safeHandle}) on NOVA`
            : `Post by @${safeHandle} on NOVA`,
          text: postUrl
            ? isProfile
              ? `Follow @${safeHandle} on NOVA: ${postUrl}`
              : `View on NOVA: ${postUrl}`
            : "Shared via NOVA",
        });
        toast.success("Shared!");
      } else {
        // Fallback: download PNG so desktop users can drop into WhatsApp Web / IG
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        toast.info("Direct file share isn't supported here — PNG downloaded instead!");
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        toast.error("Unable to share card.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyImage = async () => {
    if (!canvasRef.current || busyAction) return;
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      toast.info("Image copy isn't supported in this browser. Use Download instead.");
      return;
    }
    setBusyAction("copy");
    try {
      const blob = await canvasToPngBlob(canvasRef.current);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopiedImg(true);
      toast.success("Story card copied to clipboard!");
      setTimeout(() => setCopiedImg(false), 2200);
    } catch {
      toast.error("Couldn't copy image to clipboard.");
    } finally {
      setBusyAction(null);
    }
  };

  const content = (
    <AnimatePresence>
      {isOpen && targetEntity && (
        <motion.div
          key="story-card-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="fixed inset-0 z-[10050] flex items-center justify-center p-2.5 sm:p-5 bg-black/75 backdrop-blur-md overflow-hidden overscroll-contain touch-none"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Story Card Generator"
        >
          <motion.div
            key="story-card-dialog"
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: { type: "spring", stiffness: 400, damping: 30, mass: 0.8 },
            }}
            exit={{
              opacity: 0,
              scale: 0.94,
              y: 14,
              transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
            }}
            className="w-full max-w-[820px] max-h-[90dvh] md:h-[min(86dvh,680px)] flex flex-col md:flex-row rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] shadow-2xl overflow-hidden overscroll-contain touch-auto will-change-transform"
            onClick={(e) => e.stopPropagation()}
          >
            {/* ═══ MOBILE PINNED HEADER ═══ */}
            <div className="md:hidden shrink-0 flex items-center justify-between px-4 py-3 border-b border-[var(--border)]/60 bg-[var(--surface)]">
              <div className="flex items-center gap-2 min-w-0">
                <div className="size-8 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)] shrink-0">
                  <Sparkles className="size-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold leading-tight truncate">
                    {isProfile ? "Profile Card" : "Story Card"}
                  </h3>
                  <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                    Ready for WhatsApp &amp; IG Status
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="size-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* ═══ UNIFIED SCROLLABLE BODY ON MOBILE / SPLIT PANES ON DESKTOP ═══ */}
            <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden overscroll-contain scroll-hide">
              {/* ─── LEFT / TOP: LIVE PREVIEW ─── */}
              <div className="relative shrink-0 md:shrink md:flex-1 bg-[var(--background)]/70 flex items-center justify-center px-4 py-3.5 sm:p-5 md:p-6 border-b md:border-b-0 md:border-r border-[var(--border)]/60">
                <div
                  className={`relative mx-auto flex items-center justify-center rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/10 transition-all duration-200 ${
                    aspect === "story"
                      ? "w-[min(220px,56vw)] md:w-auto md:h-full md:max-h-full aspect-[9/16]"
                      : "w-[min(260px,68vw)] md:w-auto md:h-full md:max-h-full aspect-[4/5]"
                  }`}
                >
                  <canvas
                    ref={canvasRef}
                    className="block w-full h-full object-contain"
                    aria-label="Story card preview"
                  />
                  {rendering && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 backdrop-blur-[2px]">
                      <Loader2 className="size-6 animate-spin text-white" />
                    </div>
                  )}
                </div>
              </div>

              {/* ─── RIGHT / BOTTOM: CONTROLS ─── */}
              <div className="w-full md:w-[320px] shrink-0 flex flex-col md:min-h-0 md:h-full">
                {/* Desktop Header */}
                <div className="hidden md:flex shrink-0 items-center justify-between px-4 py-3.5 border-b border-[var(--border)]/60">
                  <div className="flex items-center gap-2">
                    <div className="size-8 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)]">
                      <Sparkles className="size-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold leading-tight">
                        {isProfile ? "Profile Card" : "Story Card"}
                      </h3>
                      <p className="text-[11px] text-[var(--muted-foreground)]">
                        Ready for WhatsApp &amp; IG Status
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="size-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                {/* Controls content */}
                <div className="md:flex-1 md:overflow-y-auto px-4 py-3.5 space-y-4 scroll-hide overscroll-contain">
            {/* Aspect Ratio */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Format
              </p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "story", label: "Story 9:16" },
                  { id: "portrait", label: "Post 4:5" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAspect(opt.id)}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      aspect === opt.id
                        ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]"
                        : "bg-[var(--surface-2)]/70 border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme Presets */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Card Style
              </p>
              <div className="grid grid-cols-3 gap-2">
                {presets.map((p) => {
                  const active = p.id === activePreset?.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPresetId(p.id)}
                      className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary)]/10 shadow-sm"
                          : "border-[var(--border)] bg-[var(--surface-2)]/50 hover:border-[var(--foreground)]/25"
                      }`}
                    >
                      <span
                        className="size-6 rounded-full border border-white/20 shadow-inner"
                        style={{
                          background: `linear-gradient(135deg, ${p.swatch[0]}, ${p.swatch[1]})`,
                        }}
                      />
                      <span className="text-[10.5px] font-medium truncate max-w-full">
                        {p.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Multi-slide selector */}
            {mediaItems.length > 1 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Slide ({mediaIndex + 1}/{mediaItems.length})
                </p>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scroll-hide">
                  {mediaItems.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setMediaIndex(idx)}
                      className={`size-8 shrink-0 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                        idx === mediaIndex
                          ? "bg-[var(--primary)] text-white border-[var(--primary)]"
                          : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--muted-foreground)]"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Toggle chips */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                Include
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowCaption((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                    showCaption
                      ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]"
                      : "bg-[var(--surface-2)]/60 border-[var(--border)] text-[var(--muted-foreground)]"
                  }`}
                >
                  <Type className="size-3.5" />
                  <span>{isProfile ? "Bio" : "Caption"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowStats((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                    showStats
                      ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]"
                      : "bg-[var(--surface-2)]/60 border-[var(--border)] text-[var(--muted-foreground)]"
                  }`}
                >
                  <BarChart2 className="size-3.5" />
                  <span>Stats</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                    showQr
                      ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]"
                      : "bg-[var(--surface-2)]/60 border-[var(--border)] text-[var(--muted-foreground)]"
                  }`}
                >
                  <QrCode className="size-3.5" />
                  <span>QR</span>
                </button>
              </div>
            </div>
          </div>

          {/* Desktop Actions Footer */}
          <div className="hidden md:block shrink-0 px-4 py-3 border-t border-[var(--border)]/60 bg-[var(--surface-2)]/35 space-y-2">
            <button
              type="button"
              onClick={handleShare}
              disabled={rendering || Boolean(busyAction)}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-grad-btn text-white text-xs sm:text-[13px] font-semibold shadow-md hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
            >
              {busyAction === "share" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Share2 className="size-4" />
              )}
              <span>Share to Status / Apps</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={rendering || Boolean(busyAction)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-2)] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                {busyAction === "download" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Download className="size-3.5" />
                )}
                <span>Download</span>
              </button>

              <button
                type="button"
                onClick={handleCopyImage}
                disabled={rendering || Boolean(busyAction)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-2)] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                {busyAction === "copy" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : copiedImg ? (
                  <Check className="size-3.5 text-emerald-500" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                <span>{copiedImg ? "Copied" : "Copy PNG"}</span>
              </button>
            </div>
          </div>
              </div>
            </div>

          {/* Mobile Pinned Actions Footer */}
          <div className="md:hidden shrink-0 px-3.5 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] border-t border-[var(--border)]/60 bg-[var(--surface)] space-y-2">
            <button
              type="button"
              onClick={handleShare}
              disabled={rendering || Boolean(busyAction)}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-grad-btn text-white text-xs font-semibold shadow-md hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
            >
              {busyAction === "share" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Share2 className="size-4" />
              )}
              <span>Share to Status / Apps</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={rendering || Boolean(busyAction)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                {busyAction === "download" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Download className="size-3.5" />
                )}
                <span>Download</span>
              </button>

              <button
                type="button"
                onClick={handleCopyImage}
                disabled={rendering || Boolean(busyAction)}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                {busyAction === "copy" ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : copiedImg ? (
                  <Check className="size-3.5 text-emerald-500" />
                ) : (
                  <Copy className="size-3.5" />
                )}
                <span>{copiedImg ? "Copied" : "Copy PNG"}</span>
              </button>
            </div>
          </div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== "undefined" ? createPortal(content, document.body) : content;
};

export default StoryCardModal;
