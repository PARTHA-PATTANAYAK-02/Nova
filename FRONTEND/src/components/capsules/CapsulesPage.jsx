import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import {
  CalendarClock,
  Check,
  Gift,
  Hourglass,
  Loader2,
  Lock,
  LockOpen,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  User,
  Zap,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiUrl } from "@/lib/api";
import { setActivityBadgesPartial } from "@/lib/activityBadges";
import { getDisplayName, getErrorMessage } from "@/lib/utils";

const CAPSULE_THEME_STYLES = {
  cosmic: {
    label: "Cosmic",
    swatch: "from-violet-600 via-indigo-600 to-fuchsia-600",
    card: "from-violet-500/20 via-indigo-500/12 to-fuchsia-500/18 border-violet-500/35",
    badge: "bg-violet-500/20 text-violet-300 border-violet-400/30",
  },
  sunset: {
    label: "Sunset",
    swatch: "from-rose-500 via-orange-500 to-amber-400",
    card: "from-rose-500/20 via-orange-500/12 to-amber-500/18 border-rose-500/35",
    badge: "bg-rose-500/20 text-rose-300 border-rose-400/30",
  },
  aurora: {
    label: "Aurora",
    swatch: "from-emerald-500 via-teal-500 to-cyan-400",
    card: "from-emerald-500/20 via-teal-500/12 to-cyan-500/18 border-cyan-500/35",
    badge: "bg-cyan-500/20 text-cyan-300 border-cyan-400/30",
  },
  gold: {
    label: "Gold",
    swatch: "from-amber-400 via-yellow-500 to-orange-400",
    card: "from-amber-500/22 via-yellow-500/12 to-orange-500/15 border-amber-400/40",
    badge: "bg-amber-500/20 text-amber-300 border-amber-400/35",
  },
  minimal: {
    label: "Obsidian",
    swatch: "from-slate-500 via-zinc-600 to-slate-800",
    card: "from-slate-500/14 via-zinc-500/10 to-slate-700/12 border-[var(--border)]",
    badge: "bg-[var(--surface-2)] text-[var(--muted-foreground)] border-[var(--border)]",
  },
};

function toLocalDateTimeInput(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function getNextNewYear() {
  const now = new Date();
  return new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0);
}

function formatCountdown(unlockAt, nowMs) {
  const diff = new Date(unlockAt).getTime() - nowMs;
  if (diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

function formatDateLabel(iso) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const CapsulesPage = () => {
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const myId = user?._id?.toString() || "";

  const [tab, setTab] = useState("received");
  const [capsules, setCapsules] = useState([]);
  const [readyCount, setReadyCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [forFriend, setForFriend] = useState(false);
  const [friendQuery, setFriendQuery] = useState("");
  const [friendResults, setFriendResults] = useState([]);
  const [selectedFriend, setSelectedFriend] = useState(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [theme, setTheme] = useState("cosmic");
  const [unlockPreset, setUnlockPreset] = useState("7d");
  const [customUnlock, setCustomUnlock] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 7 * 86400000))
  );
  const [creating, setCreating] = useState(false);

  // Reveal modal
  const [revealCapsule, setRevealCapsule] = useState(null);
  const [openingId, setOpeningId] = useState("");
  const [deletingId, setDeletingId] = useState("");

  // Live 1s clock for ticking countdowns
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const loadCapsules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get(apiUrl(`/api/v1/capsule?box=${tab}`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        setCapsules(res.data.capsules || []);
        setReadyCount(Number(res.data.readyCount || 0));
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to load Time Capsules."));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadCapsules();
  }, [loadCapsules]);

  useEffect(() => {
    if (!loading) setActivityBadgesPartial({ readyCapsules: readyCount });
  }, [loading, readyCount]);

  // Friend search when creating a gift capsule
  useEffect(() => {
    if (!createOpen || !forFriend) return undefined;
    const q = friendQuery.trim();
    if (q.length < 2) {
      setFriendResults([]);
      return undefined;
    }
    let active = true;
    const t = window.setTimeout(() => {
      axios
        .get(apiUrl(`/api/v1/user/search?q=${encodeURIComponent(q)}`), {
          withCredentials: true,
        })
        .then((res) => {
          if (active && res.data?.success) {
            setFriendResults(
              (res.data.users || []).filter((u) => String(u._id) !== myId)
            );
          }
        })
        .catch(() => {});
    }, 260);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [createOpen, forFriend, friendQuery, myId]);

  const resolvedUnlockDate = useMemo(() => {
    const now = Date.now();
    if (unlockPreset === "tomorrow") return new Date(now + 24 * 3600000);
    if (unlockPreset === "7d") return new Date(now + 7 * 24 * 3600000);
    if (unlockPreset === "30d") return new Date(now + 30 * 24 * 3600000);
    if (unlockPreset === "newyear") return getNextNewYear();
    return new Date(customUnlock);
  }, [unlockPreset, customUnlock]);

  const resetCreateForm = () => {
    setForFriend(false);
    setFriendQuery("");
    setFriendResults([]);
    setSelectedFriend(null);
    setTitle("");
    setMessage("");
    setTheme("cosmic");
    setUnlockPreset("7d");
  };

  const handleCreate = async (e) => {
    e?.preventDefault();
    if (creating) return;
    if (forFriend && !selectedFriend?._id) {
      toast.error("Search and select a friend first.");
      return;
    }
    if (!message.trim()) {
      toast.error("Write a message to seal inside the capsule.");
      return;
    }
    if (Number.isNaN(resolvedUnlockDate.getTime()) || resolvedUnlockDate.getTime() <= Date.now() + 30000) {
      toast.error("Pick an unlock time at least 1 minute in the future.");
      return;
    }

    setCreating(true);
    try {
      const res = await axios.post(
        apiUrl("/api/v1/capsule"),
        {
          recipientId: forFriend ? selectedFriend._id : myId,
          title: title.trim(),
          message: message.trim(),
          theme,
          unlockAt: resolvedUnlockDate.toISOString(),
        },
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success(res.data.message);
        setCreateOpen(false);
        resetCreateForm();
        const nextTab = forFriend ? "sent" : "received";
        if (tab === nextTab) loadCapsules();
        else setTab(nextTab);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to seal Time Capsule."));
    } finally {
      setCreating(false);
    }
  };

  const handleOpenCapsule = async (capsule) => {
    if (openingId) return;
    if (capsule.openedAt && capsule.message) {
      setRevealCapsule(capsule);
      return;
    }
    setOpeningId(capsule._id);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/capsule/${capsule._id}/open`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success && res.data.capsule) {
        const opened = res.data.capsule;
        setRevealCapsule(opened);
        setCapsules((prev) =>
          prev.map((c) => (c._id === opened._id ? opened : c))
        );
        if (!capsule.openedAt) {
          setReadyCount((prev) => Math.max(0, prev - 1));
        }
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "This capsule is still sealed!"));
    } finally {
      setOpeningId("");
    }
  };

  const handleDeleteCapsule = async (capsuleId) => {
    if (deletingId) return;
    setDeletingId(capsuleId);
    try {
      const res = await axios.delete(apiUrl(`/api/v1/capsule/${capsuleId}`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        const removed = capsules.find((c) => c._id === capsuleId);
        setCapsules((prev) => prev.filter((c) => c._id !== capsuleId));
        if (removed?.isReady) setReadyCount((prev) => Math.max(0, prev - 1));
        toast.success("Time Capsule deleted.");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to delete Time Capsule."));
    } finally {
      setDeletingId("");
    }
  };

  const handleShareAsPulse = async (capsule) => {
    if (!capsule?.message) return;
    try {
      const pulseText = `${capsule.title ? `${capsule.title}\n\n` : ""}${capsule.message}\n\n#TimeCapsule`.slice(
        0,
        500
      );
      const res = await axios.post(
        apiUrl("/api/v1/pulse"),
        { type: "thought", content: pulseText, topic: "general" },
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success("Shared to Nova Pulse!");
        setRevealCapsule(null);
        navigate(`/pulse/${res.data.pulse._id}`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to share to Pulse."));
    }
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
      {/* Header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="size-10 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)] shrink-0">
            <Hourglass className="size-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-[19px] sm:text-[22px] font-bold tracking-tight text-[var(--foreground)] leading-none">
              Time Capsules
            </h1>
            <p className="text-[11.5px] text-[var(--muted-foreground)] mt-1 truncate">
              Write now. Seal it. Open when the moment arrives.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            resetCreateForm();
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-grad-btn text-white text-xs font-semibold shadow-lg shadow-[var(--primary)]/25 hover:brightness-110 active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <Plus className="size-4" />
          <span>Seal Capsule</span>
        </button>
      </header>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        {[
          { id: "received", label: "Received" },
          { id: "ready", label: "Ready", count: readyCount },
          { id: "sent", label: "Sent" },
        ].map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                active
                  ? "bg-[var(--primary)] border-[var(--primary)] text-white shadow-sm"
                  : "bg-[var(--surface)]/75 border-[var(--border)]/70 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              <span>{t.label}</span>
              {t.count > 0 && (
                <span
                  className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                    active ? "bg-white/25 text-white" : "bg-amber-500 text-black"
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 gap-2 text-xs text-[var(--muted-foreground)]">
          <Loader2 className="size-5 animate-spin text-[var(--primary)]" />
          <span>Loading Time Capsules…</span>
        </div>
      ) : capsules.length === 0 ? (
        <div className="rounded-3xl bg-[var(--surface)]/70 border border-[var(--border)]/60 p-10 text-center space-y-3">
          <div className="mx-auto size-12 rounded-2xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center">
            <Hourglass className="size-6" />
          </div>
          <p className="text-sm font-bold text-[var(--foreground)]">
            {tab === "ready"
              ? "No capsules ready to open right now"
              : tab === "sent"
                ? "You haven't sent any gift capsules yet"
                : "No Time Capsules sealed yet"}
          </p>
          <p className="text-xs text-[var(--muted-foreground)] max-w-xs mx-auto">
            Seal a goal for your future self or send a surprise locked note to a friend!
          </p>
          <button
            type="button"
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
            className="px-4 py-1.5 rounded-full bg-grad-btn text-white text-xs font-semibold cursor-pointer"
          >
            Seal your first capsule
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {capsules.map((c) => {
            const themeStyle = CAPSULE_THEME_STYLES[c.theme] || CAPSULE_THEME_STYLES.cosmic;
            const countdown = formatCountdown(c.unlockAt, nowMs);
            const isNowUnlocked = !countdown;
            const isRecipient = String(c.recipient?._id || c.recipient) === myId;
            const person = tab === "sent" ? c.recipient : c.sender;
            const canOpen = isNowUnlocked && isRecipient;

            return (
              <div
                key={c._id}
                className={`relative rounded-3xl border bg-gradient-to-br p-4 space-y-3 overflow-hidden transition-all duration-200 ${themeStyle.card} ${
                  canOpen && !c.openedAt ? "ring-1 ring-amber-400/50 shadow-lg shadow-amber-500/10" : ""
                }`}
              >
                {/* Top row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar className="size-8 ring-1 ring-white/20 shrink-0">
                      <AvatarImage src={person?.profilePicture} />
                      <AvatarFallback className="text-[11px] font-bold">
                        {getDisplayName(person, "U").charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--foreground)] truncate">
                        {c.isSelf
                          ? "Note to future self"
                          : tab === "sent"
                            ? `To @${person?.username || "friend"}`
                            : `From @${person?.username || "friend"}`}
                      </p>
                      <p className="text-[10.5px] text-[var(--muted-foreground)] truncate">
                        Sealed {new Date(c.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === c._id}
                    onClick={() => handleDeleteCapsule(c._id)}
                    aria-label="Delete capsule"
                    className="size-7 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-rose-400 hover:bg-black/20 cursor-pointer shrink-0 transition-colors"
                  >
                    {deletingId === c._id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </button>
                </div>

                {/* Title */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${themeStyle.badge}`}
                    >
                      {isNowUnlocked ? (
                        c.openedAt ? (
                          <>
                            <LockOpen className="size-2.5" />
                            Opened
                          </>
                        ) : (
                          <>
                            <Sparkles className="size-2.5" />
                            Ready!
                          </>
                        )
                      ) : (
                        <>
                          <Lock className="size-2.5" />
                          Sealed
                        </>
                      )}
                    </span>
                    {!c.isSelf && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 text-[var(--foreground)]/85">
                        <Gift className="size-2.5" />
                        Gift
                      </span>
                    )}
                  </div>

                  <h3 className="text-[15px] font-bold text-[var(--foreground)] leading-snug line-clamp-2">
                    {c.title || "Untitled Time Capsule"}
                  </h3>
                </div>

                {/* Sealed countdown vs Opened preview vs Ready action */}
                {!isNowUnlocked ? (
                  <div className="rounded-2xl bg-black/20 border border-white/10 px-3 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--muted-foreground)] flex items-center gap-1.5">
                      <CalendarClock className="size-3.5 shrink-0" />
                      Unlocks in
                    </span>
                    <span className="text-xs font-bold font-mono text-[var(--foreground)] tabular-nums">
                      {countdown}
                    </span>
                  </div>
                ) : c.openedAt && c.message ? (
                  <div className="space-y-2">
                    <p className="text-xs text-[var(--foreground)]/88 leading-relaxed line-clamp-3 whitespace-pre-wrap break-words">
                      {c.message}
                    </p>
                    <button
                      type="button"
                      onClick={() => setRevealCapsule(c)}
                      className="text-[11.5px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      Read full note →
                    </button>
                  </div>
                ) : canOpen ? (
                  <button
                    type="button"
                    disabled={openingId === c._id}
                    onClick={() => handleOpenCapsule(c)}
                    className="w-full py-2.5 rounded-2xl bg-grad-btn text-white text-xs font-bold shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    {openingId === c._id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <>
                        <Sparkles className="size-3.5" />
                        <span>Break Seal &amp; Open</span>
                      </>
                    )}
                  </button>
                ) : (
                  <p className="text-[11.5px] text-[var(--muted-foreground)] italic">
                    Unlocked — waiting for @{c.recipient?.username || "friend"} to open.
                  </p>
                )}

                <p className="text-[10.5px] text-[var(--muted-foreground)]/80">
                  {isNowUnlocked ? "Unlocked" : "Opens"} {formatDateLabel(c.unlockAt)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══ Create / Seal Capsule Modal ═══ */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-4 sm:p-5 gap-3 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--foreground)]">
              <span className="size-8 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center">
                <Hourglass className="size-4" />
              </span>
              Seal a Time Capsule
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-3">
            {/* Self vs Friend Toggle */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--surface-2)]/80 border border-[var(--border)]/60">
              <button
                type="button"
                onClick={() => {
                  setForFriend(false);
                  setSelectedFriend(null);
                }}
                className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  !forFriend
                    ? "bg-[var(--primary)] text-white shadow-sm"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                }`}
              >
                <User className="size-3.5" />
                For Myself
              </button>
              <button
                type="button"
                onClick={() => setForFriend(true)}
                className={`py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  forFriend
                    ? "bg-[var(--primary)] text-white shadow-sm"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                }`}
              >
                <Gift className="size-3.5" />
                For a Friend
              </button>
            </div>

            {/* Friend Picker */}
            {forFriend && (
              <div className="space-y-2">
                {selectedFriend ? (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/35">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar className="size-7">
                        <AvatarImage src={selectedFriend.profilePicture} />
                        <AvatarFallback className="text-[10px] font-bold">
                          {getDisplayName(selectedFriend, "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-xs font-semibold text-[var(--foreground)] truncate">
                        @{selectedFriend.username}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedFriend(null)}
                      className="text-[11px] font-semibold text-[var(--primary)] cursor-pointer"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[var(--muted-foreground)]" />
                      <input
                        type="text"
                        value={friendQuery}
                        onChange={(e) => setFriendQuery(e.target.value)}
                        placeholder="Search username…"
                        className="w-full h-9 pl-8 pr-3 rounded-xl bg-[var(--surface-2)]/80 border border-[var(--border)]/70 text-xs text-[var(--foreground)] outline-none focus:border-[var(--primary)]/60"
                      />
                    </div>
                    {friendResults.length > 0 && (
                      <div className="max-h-32 overflow-y-auto scroll-hide rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1 space-y-0.5">
                        {friendResults.map((u) => (
                          <button
                            key={u._id}
                            type="button"
                            onClick={() => {
                              setSelectedFriend(u);
                              setFriendResults([]);
                            }}
                            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[var(--surface)] cursor-pointer text-left"
                          >
                            <Avatar className="size-6">
                              <AvatarImage src={u.profilePicture} />
                              <AvatarFallback className="text-[10px]">
                                {getDisplayName(u, "U").charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-xs font-semibold text-[var(--foreground)] truncate">
                              {getDisplayName(u, u.username)} (@{u.username})
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Title */}
            <input
              type="text"
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Envelope title (e.g. Goals for 2027)"
              className="w-full h-9 px-3 rounded-xl bg-[var(--surface-2)]/80 border border-[var(--border)]/70 text-xs text-[var(--foreground)] outline-none focus:border-[var(--primary)]/60"
            />

            {/* Secret Message */}
            <div className="space-y-1">
              <textarea
                value={message}
                rows={4}
                maxLength={2000}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your secret note… Nobody can read this until the unlock date!"
                className="w-full px-3 py-2.5 rounded-2xl bg-[var(--surface-2)]/80 border border-[var(--border)]/70 text-[13.5px] text-[var(--foreground)] outline-none focus:border-[var(--primary)]/60 resize-none"
              />
              <p className="text-[10.5px] text-right text-[var(--muted-foreground)] tabular-nums">
                {message.length}/2000
              </p>
            </div>

            {/* Unlock Date Presets */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-[var(--muted-foreground)] flex items-center gap-1.5">
                <CalendarClock className="size-3.5 text-[var(--primary)]" />
                Unlock when?
              </p>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: "tomorrow", label: "Tomorrow" },
                  { id: "7d", label: "7 days" },
                  { id: "30d", label: "30 days" },
                  { id: "newyear", label: "New Year" },
                  { id: "custom", label: "Custom" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setUnlockPreset(p.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-all ${
                      unlockPreset === p.id
                        ? "bg-[var(--primary)]/18 border-[var(--primary)]/55 text-[var(--primary)]"
                        : "bg-[var(--surface-2)]/65 border-[var(--border)]/65 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {unlockPreset === "custom" && (
                <input
                  type="datetime-local"
                  value={customUnlock}
                  min={toLocalDateTimeInput(new Date(Date.now() + 60000))}
                  onChange={(e) => setCustomUnlock(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-[var(--surface-2)]/80 border border-[var(--border)]/70 text-xs text-[var(--foreground)] outline-none focus:border-[var(--primary)]/60"
                />
              )}
            </div>

            {/* Envelope Theme Swatches */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-semibold text-[var(--muted-foreground)]">
                Theme
              </span>
              <div className="flex items-center gap-2">
                {Object.entries(CAPSULE_THEME_STYLES).map(([id, cfg]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTheme(id)}
                    title={cfg.label}
                    aria-label={cfg.label}
                    className={`size-6 rounded-full bg-gradient-to-tr ${cfg.swatch} flex items-center justify-center cursor-pointer transition-transform ${
                      theme === id ? "scale-115 ring-2 ring-white/80" : "opacity-75 hover:opacity-100"
                    }`}
                  >
                    {theme === id && <Check className="size-3 text-white" strokeWidth={3} />}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={creating || !message.trim()}
              className="w-full h-10 rounded-full bg-grad-btn text-white text-xs font-bold shadow-lg shadow-[var(--primary)]/25 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-45 inline-flex items-center justify-center gap-1.5"
            >
              {creating ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <>
                  <Send className="size-3.5" />
                  <span>Seal Capsule</span>
                </>
              )}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      {/* ═══ Reveal Modal ═══ */}
      <Dialog open={Boolean(revealCapsule)} onOpenChange={(open) => !open && setRevealCapsule(null)}>
        <DialogContent
          className={`max-w-md rounded-3xl border bg-gradient-to-br p-5 gap-3 shadow-2xl ${
            (CAPSULE_THEME_STYLES[revealCapsule?.theme] || CAPSULE_THEME_STYLES.cosmic).card
          } bg-[var(--surface)]`}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-[var(--foreground)]">
              <Sparkles className="size-4 text-amber-400" />
              {revealCapsule?.title || "Time Capsule Unlocked!"}
            </DialogTitle>
          </DialogHeader>

          {revealCapsule && (
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <Avatar className="size-8 ring-1 ring-white/20">
                  <AvatarImage src={revealCapsule.sender?.profilePicture} />
                  <AvatarFallback className="text-xs font-bold">
                    {getDisplayName(revealCapsule.sender, "U").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--foreground)]">
                    {revealCapsule.isSelf
                      ? "From your past self"
                      : `From ${getDisplayName(revealCapsule.sender, "Friend")}`}
                  </p>
                  <p className="text-[10.5px] text-[var(--muted-foreground)]">
                    Sealed {formatDateLabel(revealCapsule.createdAt)}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-[var(--surface)]/85 border border-[var(--border)]/70 p-4 text-[14px] leading-relaxed text-[var(--foreground)] whitespace-pre-wrap break-words max-h-72 overflow-y-auto scroll-hide">
                {revealCapsule.message}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleShareAsPulse(revealCapsule)}
                  className="flex-1 h-9 rounded-full bg-grad-btn text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 active:scale-95 transition-all"
                >
                  <Zap className="size-3.5" />
                  <span>Share to Pulse</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRevealCapsule(null)}
                  className="px-4 h-9 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CapsulesPage;
