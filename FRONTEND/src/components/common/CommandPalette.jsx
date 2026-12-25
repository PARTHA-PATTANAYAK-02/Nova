import React, { useEffect, useState, useCallback } from "react";
import { Command } from "cmdk";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import axios from "axios";
import {
  Search,
  Home,
  Compass,
  Film,
  MessageCircle,
  Bell,
  Bookmark,
  User,
  Settings,
  Shield,
  Lock,
  Palette,
  Download,
  PlusSquare,
  Sparkles,
  Sun,
  Moon,
  Loader2,
  CornerDownLeft,
  ArrowUp,
  ArrowDown,
  Hash,
  X,
  Zap,
  Hourglass,
  MessageSquareHeart,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useTheme } from "@/hooks/useTheme";
import { apiUrl } from "@/lib/api";
import { getDisplayName } from "@/lib/utils";
import { isStandaloneApp } from "@/lib/pushNotifications";

const CommandPalette = () => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [searching, setSearching] = useState(false);

  const navigate = useNavigate();
  const { user } = useSelector((store) => store.auth);
  const {
    dark,
    setTheme,
    setDarkShade,
    setLightShade,
    activeShade,
    shadesDark,
    shadesLight,
  } = useTheme();

  // Global Ctrl+K / Cmd+K shortcut + custom event trigger
  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const handleCustomOpen = () => setOpen(true);

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("nova:open-command-palette", handleCustomOpen);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("nova:open-command-palette", handleCustomOpen);
    };
  }, []);

  // Reset search state on close
  useEffect(() => {
    if (!open) {
      setQuery("");
      setUsers([]);
      setSearching(false);
    }
  }, [open]);

  // Debounced live user search via existing /api/v1/user/search endpoint
  useEffect(() => {
    if (!open) return undefined;
    const trimmed = query.trim().replace(/^@/, "");
    if (trimmed.length < 2) {
      setUsers([]);
      setSearching(false);
      return undefined;
    }

    const controller = new AbortController();
    setSearching(true);

    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(
          apiUrl(`/api/v1/user/search?q=${encodeURIComponent(trimmed)}&limit=6`),
          { withCredentials: true, signal: controller.signal },
        );
        setUsers(res.data?.users || []);
      } catch (err) {
        if (err.code !== "ERR_CANCELED") setUsers([]);
      } finally {
        setSearching(false);
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const runAction = useCallback((fn) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setOpen(false);
    // Defer slightly so dialog closes cleanly before route change/modal open
    requestAnimationFrame(() => fn());
  }, []);

  // Ensure mobile virtual keyboard & MobileBottomNav restore immediately on close
  useEffect(() => {
    if (!open && document.activeElement instanceof HTMLElement) {
      const tag = document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") {
        document.activeElement.blur();
      }
    }
  }, [open]);

  const palettes = (dark ? shadesDark : shadesLight).slice(0, 6);
  const profilePath = `/profile/${user?.username || user?._id}`;
  const isTagQuery = query.trim().startsWith("#") && query.trim().length > 1;
  const tagSlug = query.trim().replace(/^#/, "").trim();

  const itemClass =
    "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[var(--foreground)] cursor-pointer select-none outline-none transition-colors data-[selected=true]:bg-[var(--primary)]/15 data-[selected=true]:text-[var(--primary)]";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton={false}
        className="!p-0 gap-0 max-w-xl w-[calc(100%-1.5rem)] max-sm:top-4 max-sm:bottom-auto overflow-hidden rounded-3xl bg-[var(--surface)]/95 backdrop-blur-2xl border border-[var(--border)] shadow-2xl"
      >
        <DialogTitle className="sr-only">Command Palette</DialogTitle>

        <Command
          label="Nova Command Palette"
          shouldFilter={true}
          className="flex flex-col w-full text-[var(--foreground)]"
        >
          {/* Search Input Row */}
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border)]">
            {searching ? (
              <Loader2 className="size-4 text-[var(--primary)] animate-spin shrink-0" />
            ) : (
              <Search className="size-4 text-[var(--muted-foreground)] shrink-0" />
            )}
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder="Jump to page, search people, #tag, or switch theme…"
              autoFocus
              className="flex-1 bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none border-none !ring-0 !shadow-none focus:!outline-none focus:!ring-0 focus:!shadow-none focus-visible:!outline-none focus-visible:!ring-0 focus-visible:!shadow-none"
            />
            <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--surface-2)] text-[var(--muted-foreground)] border border-[var(--border)]">
              ESC
            </kbd>
            <button
              type="button"
              onClick={() => {
                if (document.activeElement instanceof HTMLElement) {
                  document.activeElement.blur();
                }
                setOpen(false);
              }}
              aria-label="Close search"
              className="sm:hidden size-7 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] bg-[var(--surface-2)]/80 active:scale-90 transition-all cursor-pointer shrink-0"
            >
              <X className="size-3.5" />
            </button>
          </div>

          {/* Scrollable Results List */}
          <Command.List className="max-h-[46dvh] sm:max-h-[min(60dvh,420px)] overflow-y-auto p-2 space-y-1">
            <Command.Empty className="py-10 text-center text-xs text-[var(--muted-foreground)]">
              {searching ? "Searching Nova…" : "No matching commands or people found."}
            </Command.Empty>

            {/* Hashtag direct jump */}
            {isTagQuery && (
              <Command.Group
                heading="Hashtag"
                className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--muted-foreground)]"
              >
                <Command.Item
                  value={`hashtag ${tagSlug}`}
                  onSelect={() => runAction(() => navigate(`/tag/${encodeURIComponent(tagSlug)}`))}
                  className={itemClass}
                >
                  <Hash className="size-4 shrink-0 text-[var(--primary)]" />
                  <span className="font-medium truncate">Explore #{tagSlug}</span>
                </Command.Item>
              </Command.Group>
            )}

            {/* Live People Results */}
            {users.length > 0 && (
              <Command.Group
                heading="People"
                className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--muted-foreground)]"
              >
                {users.map((person) => {
                  const displayName = getDisplayName(person, "User");
                  return (
                    <Command.Item
                      key={person._id}
                      value={`person ${displayName} ${person.username || ""} ${query}`}
                      onSelect={() =>
                        runAction(() =>
                          navigate(`/profile/${person.username || person._id}`),
                        )
                      }
                      className={itemClass}
                    >
                      <Avatar className="size-7 shrink-0">
                        <AvatarImage src={person.profilePicture} />
                        <AvatarFallback className="text-[11px]">
                          {displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate leading-tight">
                          {displayName}
                        </p>
                        {person.username && (
                          <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                            @{person.username}
                          </p>
                        )}
                      </div>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            )}

            {/* Quick Actions */}
            <Command.Group
              heading="Quick Actions"
              className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--muted-foreground)]"
            >
              <Command.Item
                value="ask nova ai assistant help gemini bot caption bio"
                onSelect={() =>
                  runAction(() =>
                    window.dispatchEvent(new CustomEvent("nova:open-ai")),
                  )
                }
                className={itemClass}
              >
                <Sparkles className="size-4 shrink-0 text-cyan-400" />
                <span>Ask Nova AI</span>
              </Command.Item>

              <Command.Item
                value="new post create upload photo video"
                onSelect={() =>
                  runAction(() =>
                    window.dispatchEvent(new CustomEvent("nova:open-create-post")),
                  )
                }
                className={itemClass}
              >
                <PlusSquare className="size-4 shrink-0" />
                <span>Create New Post</span>
              </Command.Item>

              {!isStandaloneApp() && (
                <Command.Item
                  value="install app pwa download"
                  onSelect={() => runAction(() => navigate("/settings?tab=install"))}
                  className={itemClass}
                >
                  <Download className="size-4 shrink-0" />
                  <span>Install Nova App</span>
                </Command.Item>
              )}

              <Command.Item
                value={`toggle theme switch ${dark ? "light" : "dark"} mode`}
                onSelect={() => runAction(() => setTheme(dark ? "light" : "dark"))}
                className={itemClass}
              >
                {dark ? (
                  <Sun className="size-4 shrink-0" />
                ) : (
                  <Moon className="size-4 shrink-0" />
                )}
                <span>Switch to {dark ? "Light Mode" : "Dark Mode"}</span>
              </Command.Item>
            </Command.Group>

            {/* Navigation */}
            <Command.Group
              heading="Navigate"
              className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--muted-foreground)]"
            >
              {[
                { label: "Home Feed", icon: Home, path: "/", kw: "home feed" },
                { label: "Explore & Search", icon: Compass, path: "/explore", kw: "explore search discover" },
                { label: "Reels", icon: Film, path: "/reels", kw: "reels videos shorts vertical" },
                { label: "Nova Pulse", icon: Zap, path: "/pulse", kw: "pulse threads thoughts discussions polls text" },
                { label: "Time Capsules", icon: Hourglass, path: "/capsules", kw: "time capsule future note lock sealed" },
                { label: "Nova Ask", icon: MessageSquareHeart, path: "/ask", kw: "ask ama anonymous question inbox qna" },
                { label: "Messages", icon: MessageCircle, path: "/chat", kw: "messages chat dm" },
                { label: "Notifications", icon: Bell, path: "/notifications", kw: "notifications alerts" },
                {
                  label: "Saved Posts",
                  icon: Bookmark,
                  action: () => navigate(profilePath, { state: { tab: "saved" } }),
                  kw: "saved bookmarks collections",
                },
                { label: "My Profile", icon: User, path: profilePath, kw: "profile account me" },
                { label: "Settings", icon: Settings, path: "/settings", kw: "settings preferences" },
                {
                  label: "Security & Active Sessions",
                  icon: Lock,
                  path: "/settings?tab=security",
                  kw: "security password sessions devices",
                },
                {
                  label: "Privacy & Safety",
                  icon: Shield,
                  path: "/settings?tab=privacy",
                  kw: "privacy safety tagging",
                },
                {
                  label: "Appearance & Theme Studio",
                  icon: Palette,
                  path: "/settings?tab=appearance",
                  kw: "appearance theme color dark light",
                },
              ].map((nav) => {
                const Icon = nav.icon;
                return (
                  <Command.Item
                    key={nav.label}
                    value={`${nav.label} ${nav.kw}`}
                    onSelect={() =>
                      runAction(() =>
                        nav.action ? nav.action() : navigate(nav.path),
                      )
                    }
                    className={itemClass}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span>{nav.label}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>

            {/* Quick Theme Palettes */}
            <Command.Group
              heading={dark ? "Dark Palettes" : "Light Palettes"}
              className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-[var(--muted-foreground)]"
            >
              {palettes.map((palette) => (
                <Command.Item
                  key={palette.id}
                  value={`theme palette ${palette.name} ${palette.id}`}
                  onSelect={() =>
                    runAction(() =>
                      dark ? setDarkShade(palette.id) : setLightShade(palette.id),
                    )
                  }
                  className={itemClass}
                >
                  <span
                    className="size-4 rounded-full shrink-0 border border-white/20 shadow-sm"
                    style={{ background: palette.accent }}
                  />
                  <span className="flex-1 truncate">{palette.name}</span>
                  {activeShade === palette.id && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--primary)]/15 text-[var(--primary)]">
                      Active
                    </span>
                  )}
                </Command.Item>
              ))}
            </Command.Group>
          </Command.List>

          {/* Footer Hints */}
          <div className="flex items-center justify-between px-4 py-2.5 border-t border-[var(--border)] bg-[var(--surface-2)]/50 text-[11px] text-[var(--muted-foreground)]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <ArrowUp className="size-3" />
                <ArrowDown className="size-3" />
                Navigate
              </span>
              <span className="inline-flex items-center gap-1">
                <CornerDownLeft className="size-3" />
                Open
              </span>
            </div>
            <span>Tip: type @name or #tag</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
};

export default CommandPalette;
