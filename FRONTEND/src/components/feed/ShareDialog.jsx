import React, { useMemo, useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useSelector } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import {
  Check,
  Copy,
  Search,
  Send,
  Share2,
  MessageCircle,
  Sparkles,
  Loader2,
  ArrowLeft,
  Globe,
  Users,
  Bookmark,
  Plus,
  QrCode,
  Image as ImageIcon,
  X,
} from "lucide-react";
import NovaQRCodeModal from "@/components/common/NovaQRCodeModal";
import StoryCardModal from "@/components/feed/StoryCardModal";
import { apiUrl } from "@/lib/api";
import { getDisplayName, getErrorMessage } from "@/lib/utils";
import { playMessageSound } from "@/lib/sound";
import { dismissActiveInput, wasInputRecentlyBlurred } from "@/hooks/useBackButtonClose";

const STORY_QUICK_EMOJIS = ["🔥", "❤️", "😍", "😂", "✨", "💯", "👏"];

const ShareDialog = ({ open, onOpenChange, post }) => {
  const [search, setSearch] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [viewportMaxH, setViewportMaxH] = useState(null);
  const searchInputRef = useRef(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  // Blur any focused input BEFORE unmounting the dialog so mobile keyboards
  // (iOS Safari, Android Chrome, WebViews) always receive blur/focusout cleanly.
  const handleDialogOpenChange = (nextOpen) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    const hadFocusedInput = dismissActiveInput();
    searchInputRef.current?.blur?.();
    setIsSearchFocused(false);
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (hadFocusedInput || wasInputRecentlyBlurred()) {
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onOpenChange(false);
      }, 60);
    } else {
      onOpenChange(false);
    }
  };
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchPage, setSearchPage] = useState(1);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const searchRequestIdRef = useRef(0);
  const [sendingId, setSendingId] = useState(null);
  const [sentMap, setSentMap] = useState({});
  const [copied, setCopied] = useState(false);
  const [sharingToStory, setSharingToStory] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [storyCardOpen, setStoryCardOpen] = useState(false);
  const [cachedPost, setCachedPost] = useState(post || null);

  useEffect(() => {
    if (post) setCachedPost(post);
  }, [post]);

  const activePost = post || cachedPost;
  const activePostUrl =
    typeof window !== "undefined" && activePost?._id
      ? `${window.location.origin}/post/${activePost._id}`
      : "";

  // Story Customizer State
  const [isCustomizingStory, setIsCustomizingStory] = useState(false);
  const [storyCaption, setStoryCaption] = useState("");
  const [storyAudience, setStoryAudience] = useState("public");
  const [storySaveToHighlight, setStorySaveToHighlight] = useState(false);
  const [userHighlights, setUserHighlights] = useState([]);
  const [selectedHighlightId, setSelectedHighlightId] = useState("");
  const [newHighlightName, setNewHighlightName] = useState("");
  const [loadingHighlights, setLoadingHighlights] = useState(false);

  const { user, suggestedUsers } = useSelector((s) => s.auth);

  // Reset customizer & search focus state when dialog opens or closes
  useEffect(() => {
    if (!open) {
      setIsCustomizingStory(false);
      setIsSearchFocused(false);
      setSearch("");
      setStoryCaption("");
      setStoryAudience("public");
      setStorySaveToHighlight(false);
      setSelectedHighlightId("");
      setNewHighlightName("");
    }
  }, [open]);

  // Fit dialog cleanly inside the visible viewport when mobile virtual keyboard opens
  useEffect(() => {
    if (!open || typeof window === "undefined" || !window.visualViewport) {
      setViewportMaxH(null);
      return undefined;
    }

    const updateHeight = () => {
      if (window.innerWidth >= 768) {
        setViewportMaxH(null);
        return;
      }
      const vvHeight = window.visualViewport?.height || window.innerHeight;
      setViewportMaxH(Math.max(240, Math.round(vvHeight - 24)));
    };

    updateHeight();
    window.visualViewport.addEventListener("resize", updateHeight);
    return () => {
      window.visualViewport?.removeEventListener("resize", updateHeight);
    };
  }, [open]);

  const isSearchActive = isSearchFocused || search.trim().length > 0;

  // Load existing highlights when entering story customizer
  useEffect(() => {
    if (isCustomizingStory && user?._id) {
      setLoadingHighlights(true);
      axios
        .get(apiUrl(`/api/v1/story/highlights/user/${user._id}`), {
          withCredentials: true,
        })
        .then((res) => {
          if (res.data?.success) {
            setUserHighlights(res.data.highlights || []);
          }
        })
        .catch(() => {})
        .finally(() => setLoadingHighlights(false));
    }
  }, [isCustomizingStory, user?._id]);

  // Combine suggested users and following
  const candidateUsers = useMemo(() => {
    const list = [...(suggestedUsers || [])];
    const userFollowing = user?.following || [];
    userFollowing.forEach((item) => {
      const u = typeof item === "object" ? item : null;
      if (u?._id && !list.some((existing) => existing._id === u._id)) {
        list.push(u);
      }
    });
    return list.filter((u) => u?._id && u._id !== user?._id);
  }, [suggestedUsers, user]);

  useEffect(() => {
    const requestId = ++searchRequestIdRef.current;
    const query = search.trim();
    setSearchResults([]);
    setSearchPage(1);
    setSearchHasMore(false);
    setSearchError("");
    setSearchLoadingMore(false);

    if (!open || query.length < 2) {
      setSearchLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      axios
        .get(
          apiUrl(`/api/v1/user/search?q=${encodeURIComponent(query)}&page=1&limit=20`),
          { withCredentials: true, signal: controller.signal }
        )
        .then((res) => {
          if (requestId !== searchRequestIdRef.current) return;
          if (!res.data?.success) {
            throw new Error("Unable to search people.");
          }
          setSearchResults(res.data.users || []);
          setSearchHasMore(Boolean(res.data.hasMore));
        })
        .catch((err) => {
          if (requestId === searchRequestIdRef.current && err.code !== "ERR_CANCELED") {
            setSearchError(getErrorMessage(err, "Unable to search people."));
          }
        })
        .finally(() => {
          if (requestId === searchRequestIdRef.current && !controller.signal.aborted) {
            setSearchLoading(false);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, search]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const source = q.length >= 2 ? [...searchResults, ...candidateUsers] : candidateUsers;
    const seen = new Set();
    return source.filter((u) => {
      if (!u?._id || u._id === user?._id || seen.has(String(u._id))) return false;
      seen.add(String(u._id));
      if (!q) return true;
      const name = (u.fullName || "").toLowerCase();
      const uname = (u.username || "").toLowerCase();
      return name.includes(q) || uname.includes(q);
    });
  }, [candidateUsers, search, searchResults, user?._id]);

  const handleLoadMoreSearchResults = async () => {
    const query = search.trim();
    if (!open || query.length < 2 || !searchHasMore || searchLoadingMore) return;

    const requestId = searchRequestIdRef.current;
    const nextPage = searchPage + 1;
    setSearchLoadingMore(true);
    setSearchError("");
    try {
      const res = await axios.get(
        apiUrl(`/api/v1/user/search?q=${encodeURIComponent(query)}&page=${nextPage}&limit=20`),
        { withCredentials: true }
      );
      if (requestId !== searchRequestIdRef.current || search.trim() !== query) return;
      if (!res.data?.success) throw new Error("Unable to load more people.");
      setSearchResults((previous) => {
        const seen = new Set(previous.map((candidate) => String(candidate._id)));
        return [
          ...previous,
          ...(res.data.users || []).filter(
            (candidate) => candidate?._id && !seen.has(String(candidate._id))
          ),
        ];
      });
      setSearchPage(nextPage);
      setSearchHasMore(Boolean(res.data.hasMore));
    } catch (err) {
      if (requestId === searchRequestIdRef.current && search.trim() === query) {
        setSearchError(getErrorMessage(err, "Unable to load more people."));
      }
    } finally {
      if (requestId === searchRequestIdRef.current) setSearchLoadingMore(false);
    }
  };

  const collaborators = useMemo(() => {
    return (post?.collaborators || []).filter(
      (c) =>
        c &&
        (c._id || c).toString() !== (post?.author?._id || post?.author)?.toString()
    );
  }, [post?.collaborators, post?.author]);

  const postUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/post/${post?._id}`
      : "";

  const handleCopyLink = async () => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(postUrl);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = postUrl;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      playMessageSound();
      toast.success("Post link copied to clipboard!");
      setTimeout(() => setCopied(false), 2400);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const handleNativeShare = async () => {
    if (navigator?.share) {
      try {
        await navigator.share({
          title: `Post by ${getDisplayName(post?.author, "User")}`,
          text: post?.caption || "Check out this post on Nova!",
          url: postUrl,
        });
      } catch (err) {
        if (err.name !== "AbortError") {
          toast.error("Unable to share");
        }
      }
    } else {
      handleCopyLink();
    }
  };

  /* ═══ SHARE POST TO STORY WITH CUSTOM SETTINGS ═══ */
  const handleShareToStory = async () => {
    if (!post?._id || sharingToStory) return;
    try {
      setSharingToStory(true);
      const res = await axios.post(
        apiUrl("/api/v1/story/share-post"),
        {
          postId: post._id,
          caption: storyCaption.trim(),
          audience: storyAudience,
          highlightId: storySaveToHighlight && selectedHighlightId ? selectedHighlightId : undefined,
          highlightName: storySaveToHighlight && !selectedHighlightId && newHighlightName.trim() ? newHighlightName.trim() : undefined,
        },
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success("Post shared to your story! 🌟");
        window.dispatchEvent(
          new CustomEvent("nova:story-created", { detail: res.data.story })
        );
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to share to story.");
    } finally {
      setSharingToStory(false);
    }
  };

  const handleSendToFriend = async (friend) => {
    if (sendingId || sentMap[friend._id]) return;
    try {
      setSendingId(friend._id);
      const messageText = `Check out this post: ${postUrl}`;
      const res = await axios.post(
        apiUrl(`/api/v1/message/send/${friend._id}`),
        { textMessage: messageText },
        { withCredentials: true }
      );
      if (res.data.success) {
        setSentMap((prev) => ({ ...prev, [friend._id]: true }));
        playMessageSound();
        toast.success(`Sent to ${getDisplayName(friend, "user")}!`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Unable to send message.");
    } finally {
      setSendingId(null);
    }
  };

  return (
    <>
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent
        showCloseButton={false}
        style={viewportMaxH ? { maxHeight: `${viewportMaxH}px` } : undefined}
        className="max-w-[440px] p-0 !gap-0 !flex flex-col max-h-[min(86dvh,640px)] overflow-hidden rounded-3xl border border-[var(--border)]/70 bg-[var(--surface)]/95 backdrop-blur-2xl shadow-2xl !z-[60]"
      >
        {!isCustomizingStory ? (
          /* ══════════════ STANDARD SHARE VIEW ══════════════ */
          <>
            <div className="relative shrink-0 flex items-center justify-center px-4 py-3 border-b border-[var(--border)]/60 bg-[var(--surface-2)]/20">
              <DialogTitle className="text-[15px] font-semibold tracking-tight text-[var(--foreground)]">
                Share
              </DialogTitle>
              <button
                type="button"
                onClick={() => handleDialogOpenChange(false)}
                className="absolute right-3 top-1/2 -translate-y-1/2 size-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors active:scale-95 cursor-pointer"
                aria-label="Close"
              >
                <X className="size-4" strokeWidth={2.2} />
              </button>
            </div>

            {/* ═══ COMPACT STORY ACTIONS (AUTO-HIDE WHILE SEARCHING ON MOBILE) ═══ */}
            {!isSearchActive && (
              <div className="shrink-0 px-3 sm:px-4 pt-3 pb-1 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsCustomizingStory(true)}
                  className="min-w-0 flex items-center gap-2.5 p-2.5 rounded-2xl bg-gradient-to-r from-pink-500/15 via-purple-500/10 to-indigo-500/15 border border-pink-500/30 hover:border-pink-500/50 text-[var(--foreground)] active:scale-[0.98] transition-all cursor-pointer group text-left"
                >
                  <div className="size-8 rounded-full p-[1.5px] bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 shrink-0">
                    <div className="size-full rounded-full bg-[var(--surface)] flex items-center justify-center">
                      <Sparkles className="size-3.5 text-pink-500 group-hover:scale-110 transition-transform" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[var(--foreground)] leading-tight">
                      Add to story
                    </p>
                    <p className="truncate text-[10px] text-[var(--muted-foreground)] mt-0.5 leading-tight">
                      Customize &amp; post
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    setStoryCardOpen(true);
                  }}
                  className="min-w-0 flex items-center gap-2.5 p-2.5 rounded-2xl bg-[var(--surface-2)]/70 border border-[var(--border)]/70 hover:border-[var(--primary)]/50 text-[var(--foreground)] active:scale-[0.98] transition-all cursor-pointer group text-left"
                >
                  <div className="size-8 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/25 flex items-center justify-center shrink-0">
                    <ImageIcon className="size-3.5 text-[var(--primary)] group-hover:scale-110 transition-transform" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[var(--foreground)] leading-tight">
                      Story Card
                    </p>
                    <p className="truncate text-[10px] text-[var(--muted-foreground)] mt-0.5 leading-tight">
                      9:16 PNG card
                    </p>
                  </div>
                </button>
              </div>
            )}

            {/* Search friend */}
            <div className="shrink-0 px-3 sm:px-4 pt-2.5 pb-2 flex items-center gap-2">
              <div className="flex flex-1 min-w-0 items-center gap-2 px-3 py-2 rounded-2xl bg-[var(--surface-2)]/80 border border-[var(--border)]/60 focus-within:bg-[var(--surface-2)] focus-within:border-[var(--primary)]/60 focus-within:ring-2 focus-within:ring-[var(--primary)]/20 text-sm transition-all">
                <Search className="size-4 shrink-0 text-[var(--muted-foreground)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onFocus={() => setIsSearchFocused(true)}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search people to send…"
                  className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-[var(--muted-foreground)] text-[var(--foreground)]"
                />
                {searchLoading ? (
                  <Loader2 className="size-4 shrink-0 animate-spin text-[var(--primary)]" />
                ) : search ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearch("");
                      searchInputRef.current?.focus();
                    }}
                    className="p-0.5 rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer shrink-0"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>

              {isSearchActive && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setIsSearchFocused(false);
                    searchInputRef.current?.blur();
                  }}
                  className="shrink-0 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/10 transition-colors cursor-pointer"
                >
                  Done
                </button>
              )}
            </div>

            {/* Friends list — gets full remaining height cleanly */}
            <div className="flex-1 min-h-0 min-w-0 overflow-y-auto px-3 py-1 space-y-1 scroll-hide">
              {filteredUsers.length > 0 ? (
                filteredUsers.map((candidate) => {
                  const name = getDisplayName(candidate);
                  const username = candidate.username ? `@${candidate.username}` : "";
                  const initial = name.charAt(0).toUpperCase();
                  const isSent = !!sentMap[candidate._id];
                  const isSending = sendingId === candidate._id;

                  return (
                    <div
                      key={candidate._id}
                      className="flex min-w-0 items-center justify-between gap-2 p-2 rounded-2xl hover:bg-[var(--surface-2)]/70 transition-colors"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar className="size-10 border border-[var(--border)]">
                          <AvatarImage src={candidate.profilePicture} />
                          <AvatarFallback>{initial}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-medium text-[var(--foreground)] truncate">
                            {name}
                          </p>
                          {username && (
                            <p className="text-[12px] text-[var(--muted-foreground)] truncate">
                              {username}
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSendToFriend(candidate)}
                        disabled={isSent || isSending}
                        className={`
                          shrink-0 px-3 py-1.5 rounded-full text-[12.5px] font-medium
                          transition-all duration-200 outline-none flex items-center gap-1.5
                          ${
                            isSent
                              ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                              : "bg-grad-btn text-white hover:opacity-90 active:scale-95 shadow-sm"
                          }
                        `}
                      >
                        {isSent ? (
                          <>
                            <Check className="size-3.5" strokeWidth={2.5} />
                            Sent
                          </>
                        ) : isSending ? (
                          <span className="size-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                        ) : (
                          <>
                            <Send className="size-3" />
                            Send
                          </>
                        )}
                      </button>
                    </div>
                  );
                })
              ) : searchLoading ? (
                <div className="py-6 text-center text-xs text-[var(--muted-foreground)]">
                  Searching people…
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-[var(--muted-foreground)]">
                  {search.trim().length >= 2
                    ? searchError || "No users found"
                    : search
                      ? "Type at least 2 characters to search"
                      : "No friends available to send to"}
                </div>
              )}
              {searchError && filteredUsers.length > 0 && (
                <p className="px-2 py-1 text-center text-[11px] text-rose-400">
                  {searchError}
                </p>
              )}
              {searchHasMore && search.trim().length >= 2 && (
                <button
                  type="button"
                  onClick={handleLoadMoreSearchResults}
                  disabled={searchLoadingMore}
                  className="w-full rounded-xl px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--surface-2)] disabled:opacity-60"
                >
                  {searchLoadingMore ? "Loading…" : "Load more people"}
                </button>
              )}
            </div>

            {/* Quick action buttons footer — always accessible, slims to icon bar while searching */}
            <div
              className={`shrink-0 grid grid-cols-4 border-t border-[var(--border)]/50 bg-[var(--surface-2)]/40 transition-all ${
                isSearchActive ? "px-2 py-2 gap-1" : "px-2 sm:px-3 py-2.5 gap-1"
              }`}
            >
              <button
                type="button"
                onClick={handleCopyLink}
                title={copied ? "Copied" : "Copy link"}
                aria-label={copied ? "Copied link" : "Copy link"}
                className="min-w-0 flex flex-col items-center justify-center gap-1 py-1 px-1 rounded-2xl hover:bg-[var(--surface-2)] active:scale-95 transition-all text-[var(--foreground)] cursor-pointer"
              >
                <div
                  className={`${
                    isSearchActive ? "size-8" : "size-9"
                  } rounded-full flex items-center justify-center bg-[var(--surface-2)] border border-[var(--border)] text-[var(--foreground)] shadow-sm transition-all`}
                >
                  {copied ? (
                    <Check className="size-4 text-emerald-500" strokeWidth={2.5} />
                  ) : (
                    <Copy className="size-4" strokeWidth={2} />
                  )}
                </div>
                {!isSearchActive && (
                  <span className="text-[10.5px] sm:text-[11px] font-medium text-[var(--foreground)]/80 whitespace-nowrap">
                    {copied ? "Copied" : "Copy link"}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleNativeShare}
                title="Share via…"
                aria-label="Share via other apps"
                className="min-w-0 flex flex-col items-center justify-center gap-1 py-1 px-1 rounded-2xl hover:bg-[var(--surface-2)] active:scale-95 transition-all text-[var(--foreground)] cursor-pointer"
              >
                <div
                  className={`${
                    isSearchActive ? "size-8" : "size-9"
                  } rounded-full flex items-center justify-center bg-[var(--surface-2)] border border-[var(--border)] text-[var(--foreground)] shadow-sm transition-all`}
                >
                  <Share2 className="size-4" strokeWidth={2} />
                </div>
                {!isSearchActive && (
                  <span className="text-[10.5px] sm:text-[11px] font-medium text-[var(--foreground)]/80 whitespace-nowrap">
                    Share
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  setQrModalOpen(true);
                }}
                title="QR Code"
                aria-label="Open QR Code"
                className="min-w-0 flex flex-col items-center justify-center gap-1 py-1 px-1 rounded-2xl hover:bg-[var(--surface-2)] active:scale-95 transition-all text-[var(--foreground)] cursor-pointer"
              >
                <div
                  className={`${
                    isSearchActive ? "size-8" : "size-9"
                  } rounded-full flex items-center justify-center bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 shadow-sm transition-all`}
                >
                  <QrCode className="size-4" strokeWidth={2} />
                </div>
                {!isSearchActive && (
                  <span className="text-[10.5px] sm:text-[11px] font-medium text-[var(--foreground)]/80 whitespace-nowrap">
                    QR Code
                  </span>
                )}
              </button>

              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  `Check out this post: ${postUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                title="WhatsApp"
                aria-label="Share on WhatsApp"
                className="min-w-0 flex flex-col items-center justify-center gap-1 py-1 px-1 rounded-2xl hover:bg-[var(--surface-2)] active:scale-95 transition-all text-[var(--foreground)]"
              >
                <div
                  className={`${
                    isSearchActive ? "size-8" : "size-9"
                  } rounded-full flex items-center justify-center bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 shadow-sm transition-all`}
                >
                  <MessageCircle className="size-4" strokeWidth={2} />
                </div>
                {!isSearchActive && (
                  <span className="text-[10.5px] sm:text-[11px] font-medium text-[var(--foreground)]/80 whitespace-nowrap">
                    WhatsApp
                  </span>
                )}
              </a>
            </div>
          </>
        ) : (
          /* ══════════════ STORY RESHARE CUSTOMIZER VIEW ══════════════ */
          <div className="flex flex-col flex-1 min-h-0 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[var(--border)]/50 bg-[var(--surface-2)]/30">
              <button
                type="button"
                onClick={() => setIsCustomizingStory(false)}
                className="flex items-center gap-1.5 text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors p-1 rounded-lg"
              >
                <ArrowLeft className="size-4" />
                <span>Back</span>
              </button>
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                Share to Story
              </h3>
              <button
                type="button"
                onClick={() => handleDialogOpenChange(false)}
                className="size-7 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 p-4 space-y-4 overflow-y-auto scroll-hide">
              {/* Instagram-style Post Reshare Card Preview */}
              <div className="p-3 rounded-2xl bg-[var(--surface-2)]/80 border border-[var(--border)]/70 shadow-sm flex items-center gap-3">
                {collaborators.length > 0 ? (
                  <div className="relative size-10 shrink-0 select-none">
                    {/* Author Avatar (top-left) */}
                    <div className="absolute top-0 left-0 size-7 rounded-full border-2 border-[var(--surface)] ring-1 ring-[var(--border)] overflow-hidden z-10 block bg-[var(--surface)] shadow-sm">
                      <Avatar className="size-full">
                        <AvatarImage
                          src={post?.author?.profilePicture}
                          alt={post?.author?.fullName || post?.author?.username}
                          className="object-cover size-full"
                        />
                        <AvatarFallback className="text-[10px] font-bold">
                          {(post?.author?.fullName || post?.author?.username || "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </div>
                    {/* Collaborator Avatar (bottom-right) */}
                    <div className="absolute bottom-0 right-0 size-7 rounded-full border-2 border-[var(--surface)] ring-1 ring-[var(--border)] overflow-hidden z-20 block bg-[var(--surface)] shadow-sm">
                      <Avatar className="size-full">
                        <AvatarImage
                          src={collaborators[0]?.profilePicture}
                          alt={collaborators[0]?.fullName || collaborators[0]?.username}
                          className="object-cover size-full"
                        />
                        <AvatarFallback className="text-[10px] font-bold">
                          {(collaborators[0]?.fullName || collaborators[0]?.username || "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                    </div>
                  </div>
                ) : (
                  <Avatar className="size-10 border border-[var(--border)] shrink-0">
                    <AvatarImage src={post?.author?.profilePicture} />
                    <AvatarFallback>
                      {post?.author?.fullName?.[0] || post?.author?.username?.[0] || "U"}
                    </AvatarFallback>
                  </Avatar>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                      {post?.author?.fullName || post?.author?.username}
                    </p>
                    {collaborators.length > 0 && (
                      <>
                        <span className="text-[11px] text-[var(--muted-foreground)] font-normal">and</span>
                        <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                          {collaborators[0]?.fullName || collaborators[0]?.username}
                        </p>
                        {collaborators.length > 1 && (
                          <span className="text-[10px] text-[var(--muted-foreground)]">
                            +{collaborators.length - 1}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                    {collaborators.length > 0
                      ? "Collaborative Post"
                      : `@${post?.author?.username || "user"} • Post`}
                  </p>
                  {post?.caption && (
                    <p className="text-[11px] text-[var(--foreground)]/70 line-clamp-1 mt-0.5">
                      {post.caption}
                    </p>
                  )}
                </div>
                {post?.image && (
                  <div className="size-12 rounded-xl overflow-hidden shrink-0 border border-[var(--border)] bg-black/30">
                    {post.mediaType === "video" || post.image?.includes("/video/") || post.image?.endsWith(".mp4") ? (
                      <video src={post.image} className="size-full object-cover" muted playsInline />
                    ) : (
                      <img src={post.image} alt="Post preview" className="size-full object-cover" />
                    )}
                  </div>
                )}
              </div>

              {/* Add your thought / caption */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--foreground)]">
                  Add a caption or thought (optional)
                </label>
                <textarea
                  value={storyCaption}
                  onChange={(e) => setStoryCaption(e.target.value.slice(0, 150))}
                  placeholder="Say something about this post..."
                  rows={2}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] text-xs focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] resize-none"
                />
                {/* Emoji quick suggestions */}
                <div className="flex items-center gap-1.5 pt-0.5">
                  {STORY_QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setStoryCaption((prev) => (prev ? `${prev} ${emoji}` : emoji))}
                      className="size-7 rounded-full bg-[var(--surface-2)] hover:bg-[var(--surface-2)]/80 text-sm flex items-center justify-center hover:scale-120 active:scale-95 transition-all cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              {/* Audience Selector (Public vs Followers) */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--foreground)]">
                  Audience
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStoryAudience("public")}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-2xl border text-xs font-medium transition-all cursor-pointer ${
                      storyAudience === "public"
                        ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] shadow-sm font-semibold"
                        : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <Globe className="size-3.5" />
                    <span>Public (Everyone)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setStoryAudience("followers")}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-2xl border text-xs font-medium transition-all cursor-pointer ${
                      storyAudience === "followers"
                        ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] shadow-sm font-semibold"
                        : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <Users className="size-3.5" />
                    <span>Followers Only</span>
                  </button>
                </div>
              </div>

              {/* Save to Highlight toggle */}
              <div className="pt-2 border-t border-[var(--border)]/50 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bookmark className="size-3.5 text-pink-500" />
                    <span className="text-xs font-medium text-[var(--foreground)]">
                      Save as Profile Highlight
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={storySaveToHighlight}
                    onChange={(e) => setStorySaveToHighlight(e.target.checked)}
                    className="size-4 accent-[var(--primary)] cursor-pointer"
                  />
                </div>

                {storySaveToHighlight && (
                  <div className="p-3 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)]/60 space-y-2.5 animate-in fade-in duration-150">
                    {loadingHighlights ? (
                      <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)] py-1">
                        <Loader2 className="size-3 animate-spin text-[var(--primary)]" />
                        <span>Loading highlights...</span>
                      </div>
                    ) : userHighlights.length > 0 ? (
                      <div>
                        <p className="text-[11px] font-semibold text-[var(--muted-foreground)] mb-1.5">
                          Add to existing highlight:
                        </p>
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 scroll-hide">
                          {userHighlights.map((hl) => {
                            const isChosen = selectedHighlightId === hl._id;
                            return (
                              <button
                                key={hl._id}
                                type="button"
                                onClick={() => {
                                  setSelectedHighlightId(isChosen ? "" : hl._id);
                                  if (!isChosen) setNewHighlightName("");
                                }}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer shrink-0 ${
                                  isChosen
                                    ? "bg-gradient-to-r from-amber-500/20 via-pink-500/20 to-purple-500/20 border-pink-500 text-pink-400 font-bold shadow-sm"
                                    : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--foreground)]/80 hover:border-white/30"
                                }`}
                              >
                                {hl.cover ? (
                                  <img src={hl.cover} alt="" className="size-4 rounded-full object-cover" />
                                ) : (
                                  <Sparkles className="size-3 text-pink-400" />
                                )}
                                <span>{hl.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {/* Or create new highlight name */}
                    {!selectedHighlightId && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold text-[var(--muted-foreground)]">
                          {userHighlights.length > 0 ? "Or create new highlight:" : "Create new highlight:"}
                        </p>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={30}
                            value={newHighlightName}
                            onChange={(e) => setNewHighlightName(e.target.value)}
                            placeholder="e.g. Favorites, Vibes..."
                            className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Action buttons footer */}
            <div className="px-4 py-3 border-t border-[var(--border)]/50 bg-[var(--surface-2)]/40 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsCustomizingStory(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleShareToStory}
                disabled={sharingToStory}
                className="px-5 py-2 rounded-xl bg-grad-btn text-white text-xs font-semibold shadow-md hover:opacity-95 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {sharingToStory ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Sharing…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5" />
                    <span>Share to Story</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>

    <NovaQRCodeModal
      isOpen={qrModalOpen}
      onClose={() => setQrModalOpen(false)}
      url={activePostUrl}
      title={activePost?.author?.username || "Nova Post"}
      subtitle="Scan to view post"
      avatar={activePost?.author?.profilePicture}
      type="post"
    />

    <StoryCardModal
      isOpen={storyCardOpen}
      onClose={() => setStoryCardOpen(false)}
      post={activePost}
      postUrl={activePostUrl}
    />
  </>
  );
};

export default ShareDialog;
