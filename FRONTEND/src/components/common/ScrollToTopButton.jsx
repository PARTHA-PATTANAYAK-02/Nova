import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp } from "lucide-react";

const SHOW_THRESHOLD_PX = 360;
const RING_RADIUS = 19;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const ScrollToTopButton = () => {
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);
  const progressCircleRef = useRef(null);
  const visibleRef = useRef(false);

  const isDisabledRoute =
    pathname === "/chat" || pathname === "/reels" || pathname.startsWith("/post/");

  useEffect(() => {
    if (isDisabledRoute) {
      visibleRef.current = false;
      setVisible(false);
      if (progressCircleRef.current) {
        progressCircleRef.current.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
      }
      return undefined;
    }

    let rafId = null;

    const updateScrollState = () => {
      rafId = null;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll =
        Math.max(
          document.documentElement.scrollHeight,
          document.body.scrollHeight,
        ) - window.innerHeight;

      const nextVisible = scrollTop > SHOW_THRESHOLD_PX;
      if (nextVisible !== visibleRef.current) {
        visibleRef.current = nextVisible;
        setVisible(nextVisible);
      }

      const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
      if (progressCircleRef.current) {
        progressCircleRef.current.style.strokeDashoffset = String(
          RING_CIRCUMFERENCE * (1 - ratio),
        );
      }
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateScrollState);
    };

    updateScrollState();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [isDisabledRoute, pathname]);

  if (isDisabledRoute) return null;

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <button
      type="button"
      onClick={handleScrollTop}
      aria-label="Scroll back to top"
      title="Back to top"
      tabIndex={visible ? 0 : -1}
      className={`
        nova-hide-on-keyboard fixed right-4 md:right-6 z-40
        bottom-[calc(8.5rem+env(safe-area-inset-bottom,0px))] md:bottom-[5.5rem]
        size-11 rounded-full
        flex items-center justify-center
        bg-[var(--surface)]/90 backdrop-blur-xl
        border border-[var(--border)]
        text-[var(--foreground)] hover:text-[var(--primary)]
        shadow-[0_10px_28px_-8px_rgba(0,0,0,0.45)]
        transition-all duration-300 ease-out
        active:scale-90 cursor-pointer outline-none
        focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50
        ${
          visible
            ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
            : "opacity-0 translate-y-3 scale-90 pointer-events-none"
        }
      `}
    >
      {/* Live SVG scroll progress ring */}
      <svg
        className="absolute inset-0 size-full -rotate-90 pointer-events-none"
        viewBox="0 0 44 44"
        aria-hidden="true"
      >
        <circle
          cx="22"
          cy="22"
          r={RING_RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          className="text-[var(--border)]/60"
        />
        <circle
          ref={progressCircleRef}
          cx="22"
          cy="22"
          r={RING_RADIUS}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={RING_CIRCUMFERENCE}
          style={{ transition: "stroke-dashoffset 80ms linear" }}
        />
      </svg>

      <ArrowUp className="size-4 relative z-10" strokeWidth={2.3} />
    </button>
  );
};

export default ScrollToTopButton;
