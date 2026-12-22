import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { X } from "lucide-react";
import NovaAiPanel, { NovaAiOrb } from "@/components/chat/NovaAiPanel";
import { useBackButtonClose } from "@/hooks/useBackButtonClose";

const NovaAiWidget = () => {
  const { pathname } = useLocation();
  const { user } = useSelector((s) => s.auth || {});
  const [open, setOpen] = useState(false);
  const drawerRef = useRef(null);
  const orbRef = useRef(null);

  const isChatPage = pathname === "/chat";

  useBackButtonClose(open && !isChatPage, () => setOpen(false));

  // Close drawer when navigating into /chat (which has the pinned Nova AI thread)
  useEffect(() => {
    if (isChatPage && open) {
      setOpen(false);
    }
  }, [isChatPage, open]);

  // Listen to global `nova:open-ai` event (e.g., from Command Palette)
  useEffect(() => {
    const handleOpenEvent = () => setOpen(true);
    window.addEventListener("nova:open-ai", handleOpenEvent);
    return () => window.removeEventListener("nova:open-ai", handleOpenEvent);
  }, []);

  // Escape closes floating widget
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Click/tap outside closes floating widget on desktop too (same as other popups)
  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (e) => {
      const target = e.target;
      if (
        drawerRef.current?.contains(target) ||
        orbRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [open]);

  if (!user || isChatPage) return null;

  return (
    <>
      {/* Subtle tap-outside backdrop on mobile */}
      {open && (
        <div
          className="fixed inset-0 z-[10010] bg-black/45 backdrop-blur-[2px] md:hidden animate-in fade-in duration-150"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Floating Nova AI chat drawer */}
      {open && (
        <div
          ref={drawerRef}
          role="dialog"
          aria-modal="false"
          aria-label="Nova AI Assistant"
          className="
            fixed z-[10020] overflow-hidden
            inset-x-3 bottom-[calc(8.75rem+env(safe-area-inset-bottom,0px))] h-[min(68dvh,540px)]
            md:inset-x-auto md:right-6 md:bottom-[5.25rem] md:w-[390px] md:h-[min(72dvh,580px)]
            rounded-3xl border border-[var(--border)]
            bg-[var(--surface)] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6)]
            animate-in fade-in zoom-in-95 duration-150
          "
        >
          <NovaAiPanel
            user={user}
            showWindow={open}
            embedded
            onClose={() => setOpen(false)}
          />
        </div>
      )}

      {/* Floating Nova AI launcher orb (every page except /chat) */}
      <button
        ref={orbRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close Nova AI Assistant" : "Open Nova AI Assistant"}
        title={open ? "Close Nova AI" : "Ask Nova AI"}
        className="
          fixed right-4 md:right-6 z-40
          bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6
          group flex items-center justify-center
          size-12 rounded-full
          transition-transform duration-200 ease-out
          hover:scale-105 active:scale-92 cursor-pointer outline-none
          focus-visible:ring-2 focus-visible:ring-cyan-400/60
        "
      >
        {open ? (
          <div className="size-12 rounded-full bg-[var(--surface)] border border-[var(--border)] shadow-[0_10px_28px_-8px_rgba(0,0,0,0.5)] flex items-center justify-center text-[var(--foreground)]">
            <X className="size-5" />
          </div>
        ) : (
          <NovaAiOrb
            size="md"
            className="!size-12 shadow-[0_0_24px_rgba(139,92,246,0.45)] group-hover:shadow-[0_0_30px_rgba(34,211,238,0.55)] transition-shadow"
          />
        )}
      </button>
    </>
  );
};

export default NovaAiWidget;
