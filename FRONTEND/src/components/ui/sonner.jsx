import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import { toast as sonnerToast } from "sonner";

/* ══════════════════════════════════════════════════════════════
   NOVA DYNAMIC ISLAND TOAST SYSTEM
   Two-stage morphing orb → living capsule with stroke-drawn SVG
   icons, color-reactive ambient aura, error micro-shake, swipe-up
   flick dismiss, and seamless in-place message morphing.
   Replaces Sonner's DOM while preserving 100% of `toast.*` calls.
   ══════════════════════════════════════════════════════════════ */

const DEFAULT_DURATION_MS = 2500;
const DEDUP_COOLDOWN_MS = 1400;
const EXPAND_DELAY_MS = 120;
const COLLAPSE_MS = 220;

const ACCENTS = {
  success: {
    color: "#34d399",
    glow: "rgba(52, 211, 153, 0.48)",
    tint: "rgba(52, 211, 153, 0.16)",
  },
  error: {
    color: "#fb7185",
    glow: "rgba(251, 113, 133, 0.5)",
    tint: "rgba(251, 113, 133, 0.16)",
  },
  warning: {
    color: "#fbbf24",
    glow: "rgba(251, 191, 36, 0.48)",
    tint: "rgba(251, 191, 36, 0.16)",
  },
  info: {
    color: "var(--primary)",
    glow: "color-mix(in oklab, var(--primary) 55%, transparent)",
    tint: "color-mix(in oklab, var(--primary) 20%, transparent)",
  },
  loading: {
    color: "var(--primary)",
    glow: "color-mix(in oklab, var(--primary) 55%, transparent)",
    tint: "color-mix(in oklab, var(--primary) 20%, transparent)",
  },
  message: {
    color: "#a5b4fc",
    glow: "rgba(165, 180, 252, 0.45)",
    tint: "rgba(165, 180, 252, 0.16)",
  },
};

// Tiny reactive store (no React context needed — works anywhere including utils/slices)
let currentToast = null;
let customToast = null;
let seqCounter = 0;
let listeners = new Set();
const recentDedupMap = new Map();
let patched = false;

function emit() {
  for (const fn of listeners) fn();
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getSnapshot() {
  return currentToast;
}

function getCustomSnapshot() {
  return customToast;
}

function makeDedupKey(type, message) {
  if (typeof message === "string" || typeof message === "number") {
    return `${type}:${String(message).trim().toLowerCase()}`;
  }
  return null;
}

function showIsland(type, message, data = {}) {
  const explicitId = data?.id;
  const dedupKey = explicitId === undefined ? makeDedupKey(type, message) : null;
  const id = explicitId ?? (dedupKey ? `nova-island-${dedupKey}` : `nova-island-${++seqCounter}`);

  if (dedupKey && type !== "loading") {
    const now = Date.now();
    const last = recentDedupMap.get(dedupKey) || 0;
    if (now - last < DEDUP_COOLDOWN_MS && currentToast?.id === id) {
      return id;
    }
    recentDedupMap.set(dedupKey, now);
    if (recentDedupMap.size > 60) {
      for (const [k, ts] of recentDedupMap.entries()) {
        if (now - ts > 10000) recentDedupMap.delete(k);
      }
    }
  }

  const duration =
    data?.duration !== undefined
      ? data.duration
      : type === "loading"
      ? Infinity
      : DEFAULT_DURATION_MS;

  seqCounter += 1;
  currentToast = {
    id,
    seq: seqCounter,
    type,
    message,
    description: data?.description || null,
    action: data?.action || null,
    cancel: data?.cancel || null,
    duration,
    createdAt: Date.now(),
  };
  emit();
  return id;
}

function showCustom(renderFn, data = {}) {
  const id = data?.id ?? `nova-custom-${++seqCounter}`;
  seqCounter += 1;
  customToast = {
    id,
    seq: seqCounter,
    renderFn,
    duration: data?.duration ?? 3800,
    createdAt: Date.now(),
  };
  emit();
  return id;
}

function dismissToast(id) {
  let changed = false;
  if (!id || currentToast?.id === id) {
    if (currentToast) {
      currentToast = null;
      changed = true;
    }
  }
  if (!id || customToast?.id === id) {
    if (customToast) {
      customToast = null;
      changed = true;
    }
  }
  if (changed) emit();
}

function installNovaToastPatch() {
  if (patched || typeof window === "undefined") return;
  patched = true;

  const types = ["success", "error", "info", "warning", "message", "loading"];
  types.forEach((type) => {
    sonnerToast[type] = (message, data = {}) => showIsland(type, message, data);
  });

  sonnerToast.custom = (renderFn, data = {}) => showCustom(renderFn, data);
  sonnerToast.dismiss = (id) => dismissToast(id);

  sonnerToast.promise = (promiseOrFn, data = {}) => {
    const id = showIsland("loading", data.loading || "Working…", {
      id: data.id,
      duration: Infinity,
    });
    const p = typeof promiseOrFn === "function" ? promiseOrFn() : promiseOrFn;
    Promise.resolve(p)
      .then((res) => {
        const msg =
          typeof data.success === "function"
            ? data.success(res)
            : data.success || "Done";
        showIsland("success", msg, { id });
      })
      .catch((err) => {
        const msg =
          typeof data.error === "function"
            ? data.error(err)
            : data.error || "Something went wrong";
        showIsland("error", msg, { id });
      });
    return id;
  };
}

installNovaToastPatch();

/* ── Live SVG Stroke-Drawn Status Icons ── */
const IslandIcon = ({ type, seq }) => {
  const accent = ACCENTS[type] || ACCENTS.info;

  return (
    <motion.span
      key={`${type}-${seq}`}
      initial={{ scale: 0.45, opacity: 0, rotate: type === "error" ? -18 : -12 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 520, damping: 24 }}
      className="relative size-[22px] rounded-full flex items-center justify-center shrink-0"
      style={{
        background: accent.tint,
        color: accent.color,
        boxShadow: `0 0 12px -2px ${accent.glow}`,
      }}
    >
      {type === "loading" ? (
        <span
          className="size-[13px] rounded-full border-[2px] border-current border-t-transparent animate-spin"
          aria-hidden="true"
        />
      ) : (
        <svg
          viewBox="0 0 16 16"
          className="size-[13px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {type === "success" && (
            <motion.path
              d="M3.2 8.4L6.6 11.7L12.8 4.6"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.34, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            />
          )}
          {type === "error" && (
            <>
              <motion.path
                d="M4.2 4.2L11.8 11.8"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.22, delay: 0.06, ease: "easeOut" }}
              />
              <motion.path
                d="M11.8 4.2L4.2 11.8"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.22, delay: 0.14, ease: "easeOut" }}
              />
            </>
          )}
          {type === "warning" && (
            <>
              <motion.path
                d="M8 3.6V8.6"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.24, delay: 0.06 }}
              />
              <motion.circle
                cx="8"
                cy="11.8"
                r="0.7"
                fill="currentColor"
                stroke="none"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.22, type: "spring", stiffness: 500 }}
              />
            </>
          )}
          {(type === "info" || type === "message") && (
            <>
              <motion.circle
                cx="8"
                cy="4.6"
                r="0.75"
                fill="currentColor"
                stroke="none"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.08, type: "spring", stiffness: 500 }}
              />
              <motion.path
                d="M8 7.3V12"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.26, delay: 0.12 }}
              />
            </>
          )}
        </svg>
      )}
    </motion.span>
  );
};

/* ── Living Two-Stage Morphing Dynamic Island ── */
const DynamicIslandPill = ({ item, onDismiss }) => {
  const [expanded, setExpanded] = useState(false);
  const [hovered, setHovered] = useState(false);
  const timersRef = useRef([]);

  const clearTimers = () => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  };

  useEffect(() => {
    clearTimers();
    // Stage 1: appear as compact glowing orb → Stage 2: morph smoothly wide
    const expandTimer = setTimeout(() => setExpanded(true), EXPAND_DELAY_MS);
    timersRef.current.push(expandTimer);
    return clearTimers;
  }, [item.seq]);

  useEffect(() => {
    if (hovered || !Number.isFinite(item.duration)) return undefined;

    const collapseAt = Math.max(450, item.duration - COLLAPSE_MS);
    const collapseTimer = setTimeout(() => setExpanded(false), collapseAt);
    const removeTimer = setTimeout(() => onDismiss(item.id), item.duration);

    return () => {
      clearTimeout(collapseTimer);
      clearTimeout(removeTimer);
    };
  }, [item.id, item.seq, item.duration, hovered, onDismiss]);

  const accent = ACCENTS[item.type] || ACCENTS.info;
  const hasDesc = Boolean(item.description);
  const hasButtons = Boolean(item.action || item.cancel);

  const handleTap = () => {
    if (hasButtons) return;
    setExpanded(false);
    setTimeout(() => onDismiss(item.id), 140);
  };

  return (
    <motion.div
      key="nova-dynamic-island"
      role={item.type === "error" ? "alert" : "status"}
      aria-live={item.type === "error" ? "assertive" : "polite"}
      initial={{ opacity: 0, y: -30, scale: 0.4 }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        x: item.type === "error" ? [0, -6, 6, -4, 3, 0] : 0,
      }}
      exit={{
        opacity: 0,
        y: -26,
        scale: 0.42,
        transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
      }}
      transition={{
        opacity: { duration: 0.18 },
        y: { type: "spring", stiffness: 460, damping: 28, mass: 0.72 },
        scale: { type: "spring", stiffness: 460, damping: 28, mass: 0.72 },
        x: { duration: 0.36, delay: 0.12 },
      }}
      drag="y"
      dragConstraints={{ top: -60, bottom: 0 }}
      dragElastic={{ top: 0.5, bottom: 0.08 }}
      onDragEnd={(_, info) => {
        if (info.offset.y < -18 || info.velocity.y < -180) {
          onDismiss(item.id);
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={handleTap}
      className="pointer-events-auto relative select-none cursor-pointer touch-none will-change-transform"
    >
      {/* Color-reactive ambient aura glowing softly beneath the Island */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-3 -bottom-2 h-6 rounded-full opacity-55 transition-colors duration-300"
        style={{
          background: accent.glow,
          filter: "blur(14px)",
        }}
      />

      {/* Obsidian Dynamic Island Capsule */}
      <div
        className={`relative flex items-center overflow-hidden text-[#f8fafc] transition-[border-radius,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          hasDesc && expanded ? "rounded-[24px] py-2.5 pl-2.5 pr-4" : "rounded-full h-[38px] px-[8px]"
        }`}
        style={{
          background:
            "linear-gradient(180deg, #161822 0%, #090a0f 100%)",
          boxShadow:
            "0 0 0 1px rgba(255,255,255,0.12), 0 14px 30px -10px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.16)",
        }}
      >
        {/* Glowing animated SVG icon */}
        <IslandIcon type={item.type} seq={item.seq} />

        {/* Stage 2 expanding message slot (zero-jank CSS grid morph!) */}
        <div
          className="grid transition-[grid-template-columns,opacity,margin] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            gridTemplateColumns: expanded ? "1fr" : "0fr",
            opacity: expanded ? 1 : 0,
            marginLeft: expanded ? "9px" : "0px",
          }}
        >
          <div className="min-w-0 overflow-hidden flex items-center gap-2.5">
            <div className="min-w-0 max-w-[min(74vw,300px)] flex flex-col justify-center">
              <span className="text-[12.5px] font-semibold leading-[1.28] tracking-[-0.015em] text-white whitespace-nowrap truncate">
                {item.message}
              </span>
              {hasDesc && (
                <span className="text-[11px] leading-[1.32] text-white/65 truncate mt-0.5">
                  {item.description}
                </span>
              )}
            </div>

            {hasButtons && (
              <div className="flex items-center gap-1.5 shrink-0 pl-1">
                {item.cancel && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      item.cancel.onClick?.(e);
                      onDismiss(item.id);
                    }}
                    className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10.5px] font-medium text-white/85 transition-colors cursor-pointer"
                  >
                    {item.cancel.label}
                  </button>
                )}
                {item.action && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      item.action.onClick?.(e);
                      onDismiss(item.id);
                    }}
                    className="px-2.5 py-1 rounded-full bg-white/20 hover:bg-white/30 text-[10.5px] font-semibold text-white transition-colors cursor-pointer"
                  >
                    {item.action.label}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

/* ── Custom JSX Toast Wrapper (e.g. Story Reply preview) ── */
const CustomToastPill = ({ item, onDismiss }) => {
  useEffect(() => {
    if (!Number.isFinite(item.duration)) return undefined;
    const t = setTimeout(() => onDismiss(item.id), item.duration);
    return () => clearTimeout(t);
  }, [item.id, item.seq, item.duration, onDismiss]);

  return (
    <motion.div
      key={`custom-${item.seq}`}
      initial={{ opacity: 0, y: -24, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -18, scale: 0.92 }}
      transition={{ type: "spring", stiffness: 420, damping: 28 }}
      drag="y"
      dragConstraints={{ top: -50, bottom: 0 }}
      onDragEnd={(_, info) => {
        if (info.offset.y < -16) onDismiss(item.id);
      }}
      onClick={() => onDismiss(item.id)}
      className="pointer-events-auto cursor-pointer max-w-[min(92vw,360px)]"
    >
      {item.renderFn(item.id)}
    </motion.div>
  );
};

/* ── Root Host Component (drop-in replacement for <Toaster />) ── */
const Toaster = () => {
  const item = useSyncExternalStore(subscribe, getSnapshot);
  const custom = useSyncExternalStore(subscribe, getCustomSnapshot);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-x-0 z-[12500] flex flex-col items-center gap-2 pointer-events-none px-3"
      style={{ top: "calc(env(safe-area-inset-top, 0px) + 10px)" }}
    >
      <AnimatePresence mode="popLayout">
        {item && <DynamicIslandPill item={item} onDismiss={dismissToast} />}
      </AnimatePresence>
      <AnimatePresence>
        {custom && <CustomToastPill item={custom} onDismiss={dismissToast} />}
      </AnimatePresence>
    </div>,
    document.body
  );
};

export { Toaster, sonnerToast as toast };
