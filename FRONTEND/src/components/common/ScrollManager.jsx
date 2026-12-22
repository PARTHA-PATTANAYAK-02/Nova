import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

const HOME_SCROLL_KEY = "nova_home_scroll_y";

function readSavedHomeScroll() {
  if (typeof window === "undefined") return 0;
  try {
    const val = Number(window.sessionStorage.getItem(HOME_SCROLL_KEY) || 0);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function saveHomeScroll(y) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(HOME_SCROLL_KEY, String(Math.max(0, Math.round(y))));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Smart SPA scroll manager:
 * - Always scrolls to top (0, 0) when opening any non-Home page
 *   (Explore, Settings, Profile, Saved, Notifications, etc.).
 * - Remembers and restores the exact scroll position when returning to Home (`/`).
 */
const ScrollManager = () => {
  const { pathname, state } = useLocation();
  const routeKey = `${pathname}|${state?.tab || ""}`;
  const isHome = pathname === "/";

  const homeScrollRef = useRef(readSavedHomeScroll());
  const prevKeyRef = useRef(routeKey);
  const isFirstRenderRef = useRef(true);
  const isHomeRef = useRef(isHome);
  isHomeRef.current = isHome;

  // Track live scroll position ONLY while on Home (`/`)
  useEffect(() => {
    if (!isHome) return undefined;

    let rafId = null;
    const onScroll = () => {
      if (!isHomeRef.current || window.location.pathname !== "/") return;
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        // Double-check we are still on Home so route reset scrollTo(0) never overwrites saved offset
        if (!isHomeRef.current || window.location.pathname !== "/") return;
        const y = window.scrollY || document.documentElement.scrollTop || 0;
        homeScrollRef.current = y;
        saveHomeScroll(y);
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
    };
  }, [isHome]);

  // Apply scroll behavior synchronously before paint on route change
  useLayoutEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      prevKeyRef.current = routeKey;
      return;
    }

    if (prevKeyRef.current === routeKey) return;
    prevKeyRef.current = routeKey;

    if (isHome) {
      // Skip restoring if jumping directly to a notification post
      if (state?.notificationPostId) return;

      const targetY = homeScrollRef.current || readSavedHomeScroll();
      const applyRestore = () => {
        window.scrollTo({ top: targetY, left: 0, behavior: "auto" });
      };

      // Restore after Home feed layout paints
      const raf = window.requestAnimationFrame(applyRestore);
      const timer = window.setTimeout(applyRestore, 60);
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(timer);
      };
    }

    // Every other page always opens cleanly from the top
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    return undefined;
  }, [routeKey, isHome, state?.notificationPostId]);

  return null;
};

export default ScrollManager;
