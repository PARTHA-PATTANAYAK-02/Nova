import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import QRCode from "qrcode";
import {
  DownloadIcon,
  CopyIcon,
  CheckIcon,
  ShareIcon,
  XIcon,
  QrCodeIcon,
} from "@animateicons/react/lucide";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { useBackButtonClose, useBodyScrollLock } from "@/hooks/useBackButtonClose";

const NEON_THEMES = [
  {
    id: "cyber",
    name: "Cyber",
    gradient: "from-cyan-500 via-blue-500 to-indigo-600",
    borderGlow: "shadow-[0_0_35px_rgba(6,182,212,0.35)]",
    dotColor: "#06b6d4",
    accentText: "text-cyan-400",
  },
  {
    id: "purple",
    name: "Nebula",
    gradient: "from-fuchsia-500 via-purple-500 to-indigo-500",
    borderGlow: "shadow-[0_0_35px_rgba(168,85,247,0.35)]",
    dotColor: "#a855f7",
    accentText: "text-purple-400",
  },
  {
    id: "emerald",
    name: "Emerald",
    gradient: "from-emerald-400 via-teal-500 to-cyan-500",
    borderGlow: "shadow-[0_0_35px_rgba(16,185,129,0.35)]",
    dotColor: "#10b981",
    accentText: "text-emerald-400",
  },
  {
    id: "sunset",
    name: "Sunset",
    gradient: "from-amber-400 via-orange-500 to-rose-500",
    borderGlow: "shadow-[0_0_35px_rgba(244,63,94,0.35)]",
    dotColor: "#f43f5e",
    accentText: "text-rose-400",
  },
];

const NovaQRCodeModal = ({
  isOpen,
  onClose,
  url,
  title = "Nova",
  subtitle = "Scan to explore",
  avatar = "",
}) => {
  const canvasRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const [activeTheme, setActiveTheme] = useState(NEON_THEMES[0]);

  useBackButtonClose(Boolean(isOpen), onClose);
  useBodyScrollLock(Boolean(isOpen));

  // Animated icon refs
  const downloadIconRef = useRef(null);
  const copyIconRef = useRef(null);
  const shareIconRef = useRef(null);
  const closeIconRef = useRef(null);
  const qrIconRef = useRef(null);

  // Generate QR Code onto canvas
  useEffect(() => {
    if (!isOpen || !url || !canvasRef.current) return;

    QRCode.toCanvas(
      canvasRef.current,
      url,
      {
        width: 260,
        margin: 2,
        color: {
          dark: "#000000",
          light: "#ffffff",
        },
        errorCorrectionLevel: "H",
      },
      (error) => {
        if (error) {
          console.error("QR Code generation error:", error);
        }
      }
    );
  }, [isOpen, url]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy link.");
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Check out ${title} on Nova`,
          url: url,
        });
      } catch {
        // User cancelled share dialog
      }
    } else {
      handleCopyLink();
    }
  };

  const handleDownload = () => {
    const qrCanvas = canvasRef.current;
    if (!qrCanvas) return;

    // Render an export-quality branded 600x800 poster
    const poster = document.createElement("canvas");
    poster.width = 600;
    poster.height = 760;
    const ctx = poster.getContext("2d");
    if (!ctx) return;

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 600, 760);
    bgGrad.addColorStop(0, "#090b14");
    bgGrad.addColorStop(0.5, "#0e1326");
    bgGrad.addColorStop(1, "#05070e");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 600, 760);

    // Subtle neon border
    ctx.lineWidth = 4;
    ctx.strokeStyle = activeTheme.dotColor;
    ctx.strokeRect(20, 20, 560, 720);

    // Header branding
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 32px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("NOVA", 300, 80);

    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.font = "16px sans-serif";
    ctx.fillText(subtitle.toUpperCase(), 300, 110);

    // Title / Handle
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(title, 300, 155);

    // White rounded card behind QR
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(140, 200, 320, 320, 24);
    ctx.fill();

    // Draw the QR Code image
    ctx.drawImage(qrCanvas, 160, 220, 280, 280);

    // Scan CTA
    ctx.fillStyle = activeTheme.dotColor;
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("Scan with your phone camera", 300, 580);

    ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
    ctx.font = "14px sans-serif";
    ctx.fillText(url, 300, 620);

    // Download file
    const link = document.createElement("a");
    link.download = `nova-qr-${title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}.png`;
    link.href = poster.toDataURL("image/png");
    link.click();
    toast.success("QR Code downloaded!");
  };

  const modal = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="nova-qr-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 select-none overflow-y-auto overscroll-contain"
          onClick={onClose}
        >
          <motion.div
            key="nova-qr-card"
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              transition: { type: "spring", stiffness: 400, damping: 30, mass: 0.8 },
            }}
            exit={{
              opacity: 0,
              scale: 0.94,
              y: 12,
              transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
            }}
            className="relative my-auto w-full max-w-[340px] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-4 sm:p-5 shadow-2xl flex flex-col items-center will-change-transform"
            onClick={(e) => e.stopPropagation()}
          >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          onMouseEnter={() => closeIconRef.current?.startAnimation?.()}
          className="absolute top-3.5 right-3.5 p-1.5 rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          title="Close"
          aria-label="Close"
        >
          <XIcon ref={closeIconRef} size={16} />
        </button>

        {/* Compact Header: Avatar + Title + Subtitle in one sleek row */}
        <div className="flex items-center gap-3 w-full pr-8 mb-3 text-left">
          <div className={`p-[1.5px] rounded-xl bg-gradient-to-tr ${activeTheme.gradient} shrink-0 shadow-md`}>
            {avatar ? (
              <Avatar className="size-10 rounded-xl">
                <AvatarImage src={avatar} alt={title} className="object-cover" />
                <AvatarFallback className="rounded-xl bg-[var(--surface-2)] text-[var(--foreground)] font-bold text-xs">
                  {title.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            ) : (
              <div
                onMouseEnter={() => qrIconRef.current?.startAnimation?.()}
                className="size-10 rounded-xl bg-[var(--surface-2)] flex items-center justify-center text-[var(--foreground)] cursor-pointer"
              >
                <QrCodeIcon ref={qrIconRef} size={20} />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-[14px] font-bold text-[var(--foreground)] tracking-tight leading-tight truncate">
              {title}
            </h3>
            <p className="text-[11px] text-[var(--muted-foreground)] leading-tight truncate mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        {/* Neon Glowing QR Card Frame */}
        <div
          className={`relative p-2.5 rounded-2xl bg-white shadow-2xl ${activeTheme.borderGlow} transition-all duration-300`}
        >
          <div
            className={`absolute -inset-1 rounded-2xl bg-gradient-to-tr ${activeTheme.gradient} opacity-40 blur-sm -z-10`}
          />
          <canvas
            ref={canvasRef}
            className="size-[min(176px,54vw)] sm:size-48 rounded-xl block"
          />

          {/* Central Logo Stamp */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="size-8 rounded-lg bg-white/95 shadow-md flex items-center justify-center border border-zinc-200">
              <span className="text-[8px] font-black tracking-wider text-black">
                NOVA
              </span>
            </div>
          </div>
        </div>

        {/* Neon Theme Selector */}
        <div className="flex items-center gap-1.5 mt-3 p-1 rounded-full bg-[var(--surface-2)] border border-[var(--border)]">
          {NEON_THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              onClick={() => setActiveTheme(theme)}
              className={`px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold transition-all cursor-pointer ${
                activeTheme.id === theme.id
                  ? `bg-gradient-to-r ${theme.gradient} text-white shadow-md`
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              {theme.name}
            </button>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-3 gap-2 w-full mt-3">
          <button
            type="button"
            onClick={handleDownload}
            onMouseEnter={() => downloadIconRef.current?.startAnimation?.()}
            className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] active:scale-95 border border-[var(--border)] text-[var(--foreground)] transition-all cursor-pointer group"
          >
            <span className="text-cyan-400 flex items-center justify-center">
              <DownloadIcon ref={downloadIconRef} size={15} />
            </span>
            <span className="text-[11px] font-medium">Save</span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            onMouseEnter={() => copyIconRef.current?.startAnimation?.()}
            className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] active:scale-95 border border-[var(--border)] text-[var(--foreground)] transition-all cursor-pointer group"
          >
            <span className="flex items-center justify-center">
              {copied ? (
                <span className="text-emerald-400">
                  <CheckIcon size={15} />
                </span>
              ) : (
                <span className="text-indigo-400">
                  <CopyIcon ref={copyIconRef} size={15} />
                </span>
              )}
            </span>
            <span className="text-[11px] font-medium">
              {copied ? "Copied" : "Copy"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            onMouseEnter={() => shareIconRef.current?.startAnimation?.()}
            className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] active:scale-95 border border-[var(--border)] text-[var(--foreground)] transition-all cursor-pointer group"
          >
            <span className="text-rose-400 flex items-center justify-center">
              <ShareIcon ref={shareIconRef} size={15} />
            </span>
            <span className="text-[11px] font-medium">Share</span>
          </button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
};

export default NovaQRCodeModal;
