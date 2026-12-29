import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Check, Copy, Loader2, Search, Send, Share2, Zap } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { apiUrl } from "@/lib/api";
import { getDisplayName, getErrorMessage } from "@/lib/utils";
import { dismissActiveInput, wasInputRecentlyBlurred } from "@/hooks/useBackButtonClose";

const SharePulseDialog = ({ open, onOpenChange, pulse }) => {
  const [query, setQuery] = useState("");
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sendingId, setSendingId] = useState("");
  const [sentMap, setSentMap] = useState({});
  const closeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleDialogOpenChange = (nextOpen) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    const hadFocusedInput = dismissActiveInput();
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

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSentMap({});
      return undefined;
    }

    let active = true;
    setLoading(true);
    axios
      .get(apiUrl("/api/v1/message/conversations"), { withCredentials: true })
      .then((res) => {
        if (!active) return;
        const list = (res.data?.conversations || [])
          .filter((item) => item && !item.isGroup && item.user?._id)
          .map((item) => item.user);
        setFriends(list);
      })
      .catch(() => {
        if (active) setFriends([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  // Search additional users when typing
  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) return undefined;

    let active = true;
    const timer = window.setTimeout(() => {
      axios
        .get(apiUrl(`/api/v1/user/search?q=${encodeURIComponent(trimmed)}`), {
          withCredentials: true,
        })
        .then((res) => {
          if (!active || !res.data?.success) return;
          const results = res.data.users || [];
          setFriends((prev) => {
            const seen = new Set(prev.map((u) => String(u._id)));
            const merged = [...prev];
            results.forEach((u) => {
              if (u?._id && !seen.has(String(u._id))) {
                seen.add(String(u._id));
                merged.push(u);
              }
            });
            return merged;
          });
        })
        .catch(() => {});
    }, 280);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const filteredFriends = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (u) =>
        (u.username || "").toLowerCase().includes(q) ||
        (u.fullName || "").toLowerCase().includes(q)
    );
  }, [friends, query]);

  const shareUrl = pulse?._id
    ? `${window.location.origin}/pulse/${pulse._id}`
    : `${window.location.origin}/pulse`;

  const handleSendToFriend = async (friend) => {
    if (!friend?._id || !pulse?._id || sendingId || sentMap[friend._id]) return;
    setSendingId(friend._id);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/message/send/${friend._id}`),
        { textMessage: `Check out this Pulse: ${shareUrl}` },
        { withCredentials: true }
      );
      if (res.data?.success) {
        setSentMap((prev) => ({ ...prev, [friend._id]: true }));
        toast.success(`Sent to ${getDisplayName(friend, friend.username || "friend")}`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to send Pulse."));
    } finally {
      setSendingId("");
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Pulse link copied!");
    } catch {
      toast.error("Unable to copy link.");
    }
  };

  const handleNativeShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: pulse?.title || "Nova Pulse",
          url: shareUrl,
        });
      } else {
        await handleCopyLink();
      }
    } catch {
      // ignore cancel
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-w-sm rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-4 gap-3 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--foreground)]">
            <span className="size-7 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
              <Zap className="size-4" />
            </span>
            Share Pulse
          </DialogTitle>
        </DialogHeader>

        {/* Search input */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people to send…"
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-[var(--surface-2)]/80 border border-[var(--border)]/75 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none focus:border-[var(--primary)]/60"
          />
        </div>

        {/* Friends list */}
        <div className="max-h-60 overflow-y-auto scroll-hide space-y-1.5 pr-0.5">
          {loading ? (
            <div className="flex items-center justify-center py-8 gap-2 text-xs text-[var(--muted-foreground)]">
              <Loader2 className="size-4 animate-spin text-[var(--primary)]" />
              <span>Loading chats…</span>
            </div>
          ) : filteredFriends.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--muted-foreground)]">
              No chats found. Try searching a username.
            </p>
          ) : (
            filteredFriends.map((friend) => {
              const isSent = Boolean(sentMap[friend._id]);
              const isBusy = sendingId === friend._id;
              return (
                <div
                  key={friend._id}
                  className="flex items-center justify-between gap-2.5 p-2 rounded-xl hover:bg-[var(--surface-2)]/65 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="size-9 ring-1 ring-[var(--border)] shrink-0">
                      <AvatarImage src={friend.profilePicture} />
                      <AvatarFallback className="text-xs font-bold">
                        {getDisplayName(friend, "U").charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                        {getDisplayName(friend, "User")}
                      </p>
                      {friend.username && (
                        <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                          @{friend.username}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isSent || isBusy}
                    onClick={() => handleSendToFriend(friend)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer shrink-0 active:scale-95 disabled:cursor-default ${
                      isSent
                        ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                        : "bg-grad-btn text-white hover:brightness-110"
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : isSent ? (
                      <>
                        <Check className="size-3" />
                        <span>Sent</span>
                      </>
                    ) : (
                      <>
                        <Send className="size-3" />
                        <span>Send</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Quick actions */}
        <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)]/60">
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex-1 h-9 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] border border-[var(--border)]/70 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--foreground)] cursor-pointer transition-colors"
          >
            <Copy className="size-3.5" />
            <span>Copy link</span>
          </button>
          {typeof navigator !== "undefined" && Boolean(navigator.share) && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="flex-1 h-9 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] border border-[var(--border)]/70 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--foreground)] cursor-pointer transition-colors"
            >
              <Share2 className="size-3.5" />
              <span>More…</span>
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SharePulseDialog;
