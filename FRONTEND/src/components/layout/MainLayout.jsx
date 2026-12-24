import React from "react";
import { Outlet, useLocation } from "react-router-dom";
import LeftSidebar from "@/components/layout/LeftSidebar";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import CommandPalette from "@/components/common/CommandPalette";
import BackgroundUploadPill from "@/components/common/BackgroundUploadPill";
import ScrollToTopButton from "@/components/common/ScrollToTopButton";
import NovaAiWidget from "@/components/common/NovaAiWidget";
import ScrollManager from "@/components/common/ScrollManager";
import RouteProgressBar from "@/components/common/RouteProgressBar";

const MainLayout = ({ children }) => {
  const { pathname } = useLocation();
  const isChatPage = pathname === "/chat";
  const isPostPage = pathname.startsWith("/post/");
  const isReelsPage = pathname === "/reels";
  const isNoScrollPage = isChatPage || isPostPage || isReelsPage;

  return (
    <div className="relative min-h-dvh w-full">
      <ScrollManager />
      <RouteProgressBar />
      <LeftSidebar />

      <main
        className={`
          md:pl-[268px] transition-[padding] duration-300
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
