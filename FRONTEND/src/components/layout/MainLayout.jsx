import React, { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import LeftSidebar from "@/components/layout/LeftSidebar";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import CommandPalette from "@/components/common/CommandPalette";
import BackgroundUploadPill from "@/components/common/BackgroundUploadPill";
import ScrollToTopButton from "@/components/common/ScrollToTopButton";
import NovaAiWidget from "@/components/common/NovaAiWidget";
import ScrollManager from "@/components/common/ScrollManager";
import RouteProgressBar from "@/components/common/RouteProgressBar";
import { dismissActiveInput } from "@/hooks/useBackButtonClose";

const MainLayout = ({ children }) => {
  const { pathname } = useLocation();
  const isChatPage = pathname === "/chat";
  const isPostPage = pathname.startsWith("/post/");
  const isReelsPage = pathname === "/reels";
  const isNoScrollPage = isChatPage || isPostPage || isReelsPage;

  // Always dismiss any stuck mobile virtual keyboard when navigating between routes
  useEffect(() => {
    dismissActiveInput();
  }, [pathname]);

  // Global mobile virtual-keyboard flag on <html> so ALL floating UI, modals,
  // drawers, and <main> padding react cleanly across every route (including /chat).
  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const root = document.documentElement;
    const isMobileViewport = () => window.innerWidth < 768;

    const isTextInputFocused = () => {
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName?.toLowerCase();
      if (tag === "textarea" || el.isContentEditable) return true;
      if (tag === "input") {
        const type = (el.getAttribute("type") || "text").toLowerCase();
        return !["checkbox", "radio", "range", "color", "file", "button", "submit"].includes(type);
      }
      return false;
    };

    let focusTimer = null;
    const updateKeyboardState = () => {
      if (!isMobileViewport()) {
        root.classList.remove("nova-keyboard-open");
        return;
      }
      const viewportShrunk =
        window.visualViewport &&
        window.visualViewport.height < window.screen.height * 0.72 &&
        isTextInputFocused();
      root.classList.toggle("nova-keyboard-open", Boolean(isTextInputFocused() || viewportShrunk));
    };

    const handleFocusIn = () => {
      window.clearTimeout(focusTimer);
      updateKeyboardState();
    };

    const handleFocusOut = () => {
      window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(updateKeyboardState, 160);
    };

    window.addEventListener("focusin", handleFocusIn);
    window.addEventListener("focusout", handleFocusOut);
    window.addEventListener("resize", updateKeyboardState);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", updateKeyboardState);
    }

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("focusin", handleFocusIn);
      window.removeEventListener("focusout", handleFocusOut);
      window.removeEventListener("resize", updateKeyboardState);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", updateKeyboardState);
      }
      root.classList.remove("nova-keyboard-open");
    };
  }, []);

  return (
    <div className="relative min-h-dvh w-full">
      <ScrollManager />
      <RouteProgressBar />
      <LeftSidebar />

      <main
        className={`
          nova-main md:pl-[268px] transition-[padding] duration-300
          ${
            isNoScrollPage
              ? "h-dvh min-h-0 overflow-hidden pb-0 md:pb-0"
              : "min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-4"
          }
        `}
      >
        {children || <Outlet />}
      </main>

      {!isChatPage && <MobileBottomNav />}
      <ScrollToTopButton />
      <NovaAiWidget />
      <CommandPalette />
      <BackgroundUploadPill />
    </div>
  );
};

export default MainLayout;
