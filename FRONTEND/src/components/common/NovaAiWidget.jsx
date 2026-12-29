import React, { useEffect, useRef, useState } from "react";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import { useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { X } from "lucide-react";
import NovaAiPanel, { NovaAiOrb } from "@/components/chat/NovaAiPanel";
import { dismissActiveInput, useBackButtonClose } from "@/hooks/useBackButtonClose";

const NovaAiWidget = () => {
  const { pathname } = useLocation();
  const { user } = useSelector((s) => s.auth || {});
  const [open, setOpen] = useState(false);
  const drawerRef = useRef(null);
  const orbRef = useRef(null);

  const isChatPage = pathname === "/chat";

  const closeDrawer = () => {
    dismissActiveInput(drawerRef.current);
    setOpen(false);
  };

  useBackButtonClose(open && !isChatPage, closeDrawer);

  // Close drawer when navigating into /chat (which has the pinned Nova AI thread)
  useEffect(() => {
    if (isChatPage && open) {
      dismissActiveInput(drawerRef.current);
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
      if (e.key === "Escape") {
        dismissActiveInput(drawerRef.current);
        setOpen(false);
      }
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
      dismissActiveInput(drawerRef.current);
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
      {/* Mobile tap-outside backdrop */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="nova-ai-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="fixed inset-0 z-[10010] bg-black/50 backdrop-blur-[3px] md:hidden"
            onClick={closeDrawer}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Floating Nova AI drawer — expands smoothly out of & folds back into the bottom-right orb */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="nova-ai-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="false"
            aria-label="Nova AI Assistant"
            initial={{ opacity: 0, y: 36, scale: 0.72, filter: "blur(6px)" }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              filter: "blur(0px)",
              transition: {
                type: "spring",
                stiffness: 360,
                damping: 28,
                mass: 0.85,
                opacity: { duration: 0.22, ease: "easeOut" },
                filter: { duration: 0.22, ease: "easeOut" },
              },
            }}
            exit={{
              opacity: 0,
              y: 34,
              scale: 0.72,
              filter: "blur(5px)",
              transition: {
                duration: 0.26,
                ease: [0.4, 0, 1, 1],
              },
            }}
            style={{ transformOrigin: "calc(100% - 24px) 100%" }}
            className="
              nova-ai-drawer fixed z-[10020] overflow-hidden will-change-transform
              inset-x-3 bottom-[calc(8.25rem+env(safe-area-inset-bottom,0px))]
              h-[min(64dvh,540px,calc(100dvh-9.25rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)))]
              md:inset-x-auto md:right-6 md:bottom-[5.25rem] md:w-[390px] md:h-[min(72dvh,580px)]
              rounded-3xl border border-[var(--border)]
              bg-[var(--surface)] shadow-[0_28px_70px_-14px_rgba(0,0,0,0.68)]
            "
          >
            <NovaAiPanel
              user={user}
              showWindow={open}
              embedded
              onClose={closeDrawer}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Nova AI launcher orb — morphs smoothly between Orb and Close X */}
      <motion.button
        ref={orbRef}
        type="button"
        onClick={() => {
          if (open) closeDrawer();
          else setOpen(true);
        }}
        whileHover={{ scale: 1.07 }}
        whileTap={{ scale: 0.9 }}
        aria-label={open ? "Close Nova AI Assistant" : "Open Nova AI Assistant"}
        title={open ? "Close Nova AI" : "Ask Nova AI"}
        className={`
          fixed right-4 md:right-6 z-40
          bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6
          group flex items-center justify-center
          size-12 rounded-full
          cursor-pointer outline-none
          focus-visible:ring-2 focus-visible:ring-cyan-400/60
          ${open ? "" : "nova-hide-on-keyboard"}
        `}
      >
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.div
              key="orb-close"
              initial={{ opacity: 0, rotate: -90, scale: 0.65 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 90, scale: 0.65 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="size-12 rounded-full bg-[var(--surface)] border border-[var(--border)] shadow-[0_12px_30px_-8px_rgba(0,0,0,0.55)] flex items-center justify-center text-[var(--foreground)]"
            >
              <X className="size-5" />
            </motion.div>
          ) : (
            <motion.div
              key="orb-open"
              initial={{ opacity: 0, rotate: 70, scale: 0.65 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: -70, scale: 0.65 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <NovaAiOrb
                size="md"
                className="!size-12 shadow-[0_0_24px_rgba(139,92,246,0.45)] group-hover:shadow-[0_0_32px_rgba(34,211,238,0.6)] transition-shadow"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.button>
    </>
  );
};

export default NovaAiWidget;
