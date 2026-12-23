import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Crop,
  Loader2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useBackButtonClose } from "@/hooks/useBackButtonClose";

const FILTER_PRESETS = [
  { id: "original", name: "Original", filter: "", warmth: 0, vignette: 0 },
  {
    id: "vivid",
    name: "Vivid",
    filter: "contrast(1.14) saturate(1.38) brightness(1.03)",
    warmth: 0,
    vignette: 0,
  },
  {
    id: "warm",
    name: "Warm",
    filter: "brightness(1.04) contrast(1.06) saturate(1.18) sepia(0.14)",
    warmth: 18,
    vignette: 10,
  },
  {
    id: "cool",
    name: "Cool",
    filter: "brightness(1.02) contrast(1.08) saturate(0.95) hue-rotate(-8deg)",
    warmth: -18,
    vignette: 10,
  },
  {
    id: "vintage",
    name: "Vintage",
    filter: "sepia(0.32) contrast(1.08) brightness(1.04) saturate(0.88)",
    warmth: 12,
    vignette: 32,
  },
  {
    id: "mono",
    name: "Mono",
    filter: "grayscale(1) contrast(1.22) brightness(1.02)",
    warmth: 0,
    vignette: 22,
  },
  {
    id: "dreamy",
    name: "Dreamy",
    filter: "brightness(1.1) contrast(0.92) saturate(1.15)",
    warmth: 8,
    vignette: 0,
  },
  {
    id: "moody",
    name: "Moody",
    filter: "contrast(1.26) brightness(0.9) saturate(0.8)",
    warmth: -6,
    vignette: 42,
  },
];

const ASPECT_OPTIONS = [
  { id: "free", label: "Original", ratio: null },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
];

const DEFAULT_EDIT = {
  presetId: "original",
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  vignette: 0,
  aspectId: "free",
  rotation: 0, // 0 | 90 | 180 | 270
  zoom: 1,
};

const MAX_EXPORT_SIDE = 1600;

function composeCanvasFilter(edit) {
  const preset = FILTER_PRESETS.find((p) => p.id === edit.presetId);
  const parts = [];
  if (preset?.filter) parts.push(preset.filter);
  if (edit.brightness !== 100) parts.push(`brightness(${edit.brightness / 100})`);
  if (edit.contrast !== 100) parts.push(`contrast(${edit.contrast / 100})`);
  if (edit.saturation !== 100) parts.push(`saturate(${edit.saturation / 100})`);
  return parts.length > 0 ? parts.join(" ") : "none";
}

function renderEditedImageToCanvas(canvas, img, edit) {
  if (!canvas || !img) return;

  const rot = ((edit.rotation % 360) + 360) % 360;
  const isSwapped = rot === 90 || rot === 270;
  const naturalW = isSwapped ? img.naturalHeight : img.naturalWidth;
  const naturalH = isSwapped ? img.naturalWidth : img.naturalHeight;

  const aspectOpt = ASPECT_OPTIONS.find((a) => a.id === edit.aspectId);
  const targetRatio = aspectOpt?.ratio || naturalW / naturalH;

  // Determine source crop box (in rotated coordinate space)
  let cropW = naturalW;
  let cropH = naturalH;
  const naturalRatio = naturalW / naturalH;

  if (naturalRatio > targetRatio) {
    cropW = naturalH * targetRatio;
  } else {
    cropH = naturalW / targetRatio;
  }

  // Apply zoom
  const zoom = Math.max(1, Math.min(2, Number(edit.zoom) || 1));
  cropW /= zoom;
  cropH /= zoom;

  // Output size capped cleanly for sharp uploads without huge payloads
  const scale = Math.min(1, MAX_EXPORT_SIDE / Math.max(cropW, cropH));
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));

  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, outW, outH);
  ctx.filter = composeCanvasFilter(edit);

  // Move to center, rotate, and draw scaled image so crop region fills canvas
  const drawScaleX = outW / cropW;
  const drawScaleY = outH / cropH;
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(drawScaleX, drawScaleY);
  ctx.drawImage(
    img,
    -img.naturalWidth / 2,
    -img.naturalHeight / 2,
    img.naturalWidth,
    img.naturalHeight
  );
  ctx.restore();

  // Warmth / Cool subtle tint overlay
  const totalWarmth = Number(edit.warmth) || 0;
  if (totalWarmth !== 0) {
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    const alpha = Math.min(0.45, Math.abs(totalWarmth) / 95);
    ctx.fillStyle =
      totalWarmth > 0
        ? `rgba(255, 168, 76, ${alpha})`
        : `rgba(82, 168, 255, ${alpha})`;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }

  // Vignette subtle radial edge darkening
  const vig = Math.max(0, Math.min(100, Number(edit.vignette) || 0));
  if (vig > 0) {
    ctx.save();
    const cx = outW / 2;
    const cy = outH / 2;
    const outerR = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, outerR * 0.42, cx, cy, outerR);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${(vig / 100) * 0.72})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();
  }
}

const PhotoEditorModal = ({
  isOpen,
  onClose,
  imageUrl,
  fileName = "edited-photo.jpg",
  initialEdit = null,
  onApply,
}) => {
  const [tab, setTab] = useState("filters"); // "filters" | "adjust" | "crop"
  const [edit, setEdit] = useState(() => ({ ...DEFAULT_EDIT, ...(initialEdit || {}) }));
  const [imgEl, setImgEl] = useState(null);
  const [loadingImg, setLoadingImg] = useState(false);
  const [exporting, setExporting] = useState(false);

  const previewCanvasRef = useRef(null);

  useBackButtonClose(Boolean(isOpen), onClose);

  // Sync state & dismiss any active mobile keyboard when opening editor
  useEffect(() => {
    if (!isOpen) return undefined;
    const blurActive = () => {
      const el = document.activeElement;
      if (el instanceof HTMLElement && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) {
        el.blur();
      }
    };
    blurActive();
    const t = window.setTimeout(blurActive, 60);
    setTab("filters");
    setEdit({ ...DEFAULT_EDIT, ...(initialEdit || {}) });
    return () => window.clearTimeout(t);
  }, [isOpen, imageUrl, initialEdit]);

  // Load image element from blob/object URL
  useEffect(() => {
    if (!isOpen || !imageUrl) {
      setImgEl(null);
      return undefined;
    }

    let cancelled = false;
    setLoadingImg(true);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      setImgEl(img);
      setLoadingImg(false);
    };
    img.onerror = () => {
      if (cancelled) return;
      setImgEl(null);
      setLoadingImg(false);
      toast.error("Couldn't load photo for editing.");
    };
    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [isOpen, imageUrl]);

  // Re-render live preview canvas whenever edits change
  useEffect(() => {
    if (!isOpen || !imgEl || !previewCanvasRef.current) return;
    renderEditedImageToCanvas(previewCanvasRef.current, imgEl, edit);
  }, [isOpen, imgEl, edit]);

  // Escape key closes editor
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const isDirty = useMemo(() => {
    return Object.keys(DEFAULT_EDIT).some((k) => edit[k] !== DEFAULT_EDIT[k]);
  }, [edit]);

  const selectPreset = useCallback((preset) => {
    setEdit((prev) => ({
      ...prev,
      presetId: preset.id,
      warmth: preset.warmth,
      vignette: preset.vignette,
    }));
  }, []);

  const handleReset = () => {
    setEdit({ ...DEFAULT_EDIT });
  };

  const handleRotate = () => {
    setEdit((prev) => ({ ...prev, rotation: (prev.rotation + 90) % 360 }));
  };

  const handleApply = async () => {
    if (!imgEl || exporting) return;
    setExporting(true);
    try {
      const exportCanvas = document.createElement("canvas");
      renderEditedImageToCanvas(exportCanvas, imgEl, edit);

      const blob = await new Promise((resolve, reject) => {
        exportCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Export failed"))),
          "image/jpeg",
          0.92
        );
      });

      const baseName = String(fileName || "photo").replace(/\.[^.]+$/, "");
      const editedFile = new File([blob], `${baseName}-edited.jpg`, {
        type: "image/jpeg",
      });
      const editedUrl = URL.createObjectURL(blob);

      onApply?.({ file: editedFile, url: editedUrl, edit: { ...edit } });
      toast.success("Photo edits applied!");
      onClose?.();
    } catch {
      toast.error("Couldn't apply edits. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const modalContent = (
    <AnimatePresence>
      {isOpen && imageUrl && (
        <motion.div
          key="photo-editor-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="fixed inset-0 z-[10060] pointer-events-auto flex items-center justify-center p-0 sm:p-5 bg-black/85 backdrop-blur-md"
          style={{ pointerEvents: "auto" }}
          onClick={onClose}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label="Edit Photo"
        >
          <motion.div
            key="photo-editor-modal"
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: { type: "spring", stiffness: 380, damping: 30, mass: 0.85 },
            }}
            exit={{
              opacity: 0,
              scale: 0.94,
              y: 14,
              transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
            }}
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto w-full max-w-[880px] h-[100dvh] sm:h-auto sm:max-h-[92dvh] flex flex-col md:flex-row rounded-none sm:rounded-3xl sm:border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] shadow-2xl overflow-hidden will-change-transform"
          >
            {/* ═══ LEFT / TOP: LIVE CANVAS PREVIEW ═══ */}
            <div className="relative flex-1 min-h-0 sm:min-h-[260px] sm:max-h-[48dvh] md:max-h-[92dvh] bg-black/95 flex items-center justify-center p-3 sm:p-5 overflow-hidden border-b md:border-b-0 md:border-r border-[var(--border)]/60">
              <button
                type="button"
                onClick={onClose}
                className="md:hidden absolute top-3 right-3 z-20 size-9 rounded-full flex items-center justify-center bg-black/65 text-white border border-white/20 backdrop-blur-md cursor-pointer active:scale-95"
                aria-label="Close editor"
              >
                <X className="size-4.5" />
              </button>

              <div className="relative max-w-full max-h-full flex items-center justify-center">
                <canvas
                  ref={previewCanvasRef}
                  className="block max-w-full max-h-[46dvh] md:max-h-[82dvh] w-auto h-auto rounded-2xl shadow-2xl"
                  aria-label="Edited photo preview"
                />

                {/* Rule-of-thirds grid while on Crop tab */}
                {tab === "crop" && imgEl && (
                  <div className="pointer-events-none absolute inset-0 rounded-2xl overflow-hidden border border-white/40">
                    <div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
                    <div className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
                    <div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
                    <div className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
                  </div>
                )}

                {loadingImg && (
                  <div className="flex items-center justify-center p-8">
                    <Loader2 className="size-6 animate-spin text-white/80" />
                  </div>
                )}
              </div>
            </div>

            {/* ═══ RIGHT / BOTTOM: CONTROLS ═══ */}
            <div className="w-full md:w-[320px] shrink-0 flex flex-col max-h-[50dvh] sm:max-h-[44dvh] md:max-h-[92dvh] bg-[var(--surface)]">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]/60">
                <div className="flex items-center gap-2">
                  <div className="size-8 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/25 flex items-center justify-center text-[var(--primary)]">
                    <Sparkles className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold leading-tight">Edit Photo</h3>
                    <p className="text-[11px] text-[var(--muted-foreground)]">
                      Filters, adjustments &amp; crop
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="hidden md:flex size-8 rounded-full items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                  aria-label="Close editor"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="grid grid-cols-3 gap-1 px-3 pt-2.5">
                {[
                  { id: "filters", label: "Filters", icon: Sparkles },
                  { id: "adjust", label: "Adjust", icon: SlidersHorizontal },
                  { id: "crop", label: "Crop", icon: Crop },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        active
                          ? "bg-[var(--primary)]/15 border-[var(--primary)]/40 text-[var(--primary)]"
                          : "bg-[var(--surface-2)]/50 border-transparent text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      <Icon className="size-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab Content */}
              <div className="flex-1 overflow-y-auto px-4 py-3.5 scroll-hide">
                {tab === "filters" && (
                  <div className="grid grid-cols-4 md:grid-cols-2 gap-2">
                    {FILTER_PRESETS.map((preset) => {
                      const active = edit.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => selectPreset(preset)}
                          className={`group flex flex-col items-center gap-1.5 p-1.5 rounded-2xl border transition-all cursor-pointer ${
                            active
                              ? "border-[var(--primary)] bg-[var(--primary)]/10"
                              : "border-[var(--border)] bg-[var(--surface-2)]/40 hover:border-[var(--foreground)]/25"
                          }`}
                        >
                          <div className="w-full aspect-square md:aspect-[16/10] rounded-xl overflow-hidden bg-black/40">
                            <img
                              src={imageUrl}
                              alt={preset.name}
                              style={{ filter: preset.filter || "none" }}
                              className="size-full object-cover group-hover:scale-105 transition-transform duration-200"
                            />
                          </div>
                          <span
                            className={`text-[11px] font-semibold ${
                              active ? "text-[var(--primary)]" : "text-[var(--foreground)]"
                            }`}
                          >
                            {preset.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {tab === "adjust" && (
                  <div className="space-y-3.5">
                    {[
                      { key: "brightness", label: "Brightness", min: 50, max: 150, suffix: "%" },
                      { key: "contrast", label: "Contrast", min: 50, max: 150, suffix: "%" },
                      { key: "saturation", label: "Saturation", min: 0, max: 180, suffix: "%" },
                      { key: "warmth", label: "Warmth", min: -40, max: 40, suffix: "" },
                      { key: "vignette", label: "Vignette", min: 0, max: 80, suffix: "%" },
                    ].map((ctrl) => (
                      <div key={ctrl.key} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--foreground)]">
                            {ctrl.label}
                          </span>
                          <span className="tabular-nums text-[var(--muted-foreground)] font-semibold">
                            {ctrl.key === "warmth" && edit[ctrl.key] > 0 ? "+" : ""}
                            {edit[ctrl.key]}
                            {ctrl.suffix}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          value={edit[ctrl.key]}
                          onChange={(e) =>
                            setEdit((prev) => ({
                              ...prev,
                              [ctrl.key]: Number(e.target.value),
                            }))
                          }
                          className="w-full h-1.5 rounded-full accent-[var(--primary)] bg-[var(--surface-2)] cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {tab === "crop" && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                        Aspect Ratio
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {ASPECT_OPTIONS.map((opt) => {
                          const active = edit.aspectId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setEdit((prev) => ({ ...prev, aspectId: opt.id }))}
                              className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                active
                                  ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]"
                                  : "bg-[var(--surface-2)]/60 border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--foreground)]">Zoom</span>
                        <span className="tabular-nums text-[var(--muted-foreground)] font-semibold">
                          {edit.zoom.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={2}
                        step={0.05}
                        value={edit.zoom}
                        onChange={(e) =>
                          setEdit((prev) => ({ ...prev, zoom: Number(e.target.value) }))
                        }
                        className="w-full h-1.5 rounded-full accent-[var(--primary)] bg-[var(--surface-2)] cursor-pointer"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleRotate}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:border-[var(--primary)]/40 transition-all cursor-pointer active:scale-[0.98]"
                    >
                      <RotateCw className="size-3.5" />
                      <span>Rotate 90° ({edit.rotation}°)</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="shrink-0 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-3 border-t border-[var(--border)]/60 bg-[var(--surface-2)]/40 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={!isDirty || exporting}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-all"
                >
                  <RotateCcw className="size-3.5" />
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  onClick={handleApply}
                  disabled={!imgEl || exporting}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-grad-btn text-white text-xs font-semibold shadow-md hover:opacity-95 active:scale-[0.98] disabled:opacity-50 cursor-pointer transition-all"
                >
                  {exporting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Check className="size-3.5" strokeWidth={2.5} />
                  )}
                  <span>Apply Edits</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;
  return createPortal(modalContent, document.body);
};

export default PhotoEditorModal;
