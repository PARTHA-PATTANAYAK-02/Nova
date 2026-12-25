import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowUp,
  Flame,
  Hash,
  Loader2,
  Search,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import PulseComposer from "@/components/pulse/PulseComposer";
import PulseCard from "@/components/pulse/PulseCard";
import { PULSE_TOPICS } from "@/components/pulse/pulseConstants";
import { apiUrl } from "@/lib/api";
import { getSocketInstance } from "@/redux/socketSlice";

const FEED_TABS = [
  { id: "for_you", label: "For You", icon: Sparkles },
  { id: "following", label: "Following" },
  { id: "trending", label: "Trending", icon: Flame },
];

const PulsePage = () => {
  const { id: detailId } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((s) => s.auth);
  const myId = user?._id?.toString() || "";
  const socketConnected = useSelector((s) => s.socketio?.socketConnected);

  const [tab, setTab] = useState("for_you");
  const [topic, setTopic] = useState("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [pulses, setPulses] = useState([]);
  const [pendingPulses, setPendingPulses] = useState([]);
  const [trendingTags, setTrendingTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const fetchSeqRef = useRef(0);

  // Single thread detail mode (/pulse/:id)
  const [detailPulse, setDetailPulse] = useState(null);

  const loadFeed = useCallback(
    async (nextPage = 1) => {
      if (detailId) return;
      const seq = ++fetchSeqRef.current;
      if (nextPage === 1) setLoading(true);
      else setLoadingMore(true);
      setError("");

      try {
        const params = new URLSearchParams({
          tab,
          topic,
          page: String(nextPage),
          limit: "15",
        });
        if (searchQuery) params.set("q", searchQuery);

        const res = await axios.get(apiUrl(`/api/v1/pulse?${params.toString()}`), {
          withCredentials: true,
        });
        if (seq !== fetchSeqRef.current) return; // Ignore stale response from previous tab/topic
        if (res.data?.success) {
          const incoming = res.data.pulses || [];
          setPulses((prev) =>
            nextPage === 1
              ? incoming
              : [
                  ...prev,
                  ...incoming.filter((p) => !prev.some((x) => x._id === p._id)),
                ]
          );
          setPage(nextPage);
          setHasMore(Boolean(res.data.hasMore));
        }
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        setError(
          err?.response?.data?.message || "Unable to load Nova Pulse right now."
        );
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [detailId, tab, topic, searchQuery]
  );

  useEffect(() => {
    if (detailId) {
      setLoading(true);
      setError("");
      axios
        .get(apiUrl(`/api/v1/pulse/${detailId}`), { withCredentials: true })
        .then((res) => {
          if (res.data?.success) setDetailPulse(res.data.pulse);
          else setError("Pulse not found.");
        })
        .catch(() => setError("Pulse not found."))
        .finally(() => setLoading(false));
      return;
    }
    loadFeed(1);
  }, [detailId, loadFeed]);

  // Debounce search query
  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 320);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Load trending Pulse hashtags (lightweight 2-min cached endpoint)
  const loadTrendingTags = useCallback(() => {
    if (detailId) return;
    axios
      .get(apiUrl("/api/v1/pulse/trending-tags"), { withCredentials: true })
      .then((res) => {
        if (res.data?.success) setTrendingTags(res.data.tags || []);
      })
      .catch(() => {});
  }, [detailId]);

  useEffect(() => {
    loadTrendingTags();
  }, [loadTrendingTags]);

  // Clear pending live banner when feed filter changes
  useEffect(() => {
    setPendingPulses([]);
  }, [tab, topic, searchQuery]);

  // Real-time Socket.IO live feed for newPulse & pulseDeleted
  useEffect(() => {
    if (detailId) return undefined;
    const socket = getSocketInstance();
    if (!socket) return undefined;

    const handleNewPulse = (incoming) => {
      if (!incoming?._id) return;
      const authorId = (incoming.author?._id || incoming.author)?.toString();
      // Self-created Pulses are already prepended by handleCreated
      if (authorId && authorId === myId) return;
      if (topic !== "all" && incoming.topic !== topic) return;
      if (searchQuery) return;
      if (tab === "following") {
        const followingIds = (user?.following || []).map((id) =>
          (id?._id || id)?.toString()
        );
        if (!authorId || !followingIds.includes(authorId)) return;
      }

      setPendingPulses((prev) =>
        prev.some((p) => p._id === incoming._id) ? prev : [incoming, ...prev]
      );
      if (incoming.hashtags?.length) loadTrendingTags();
    };

    const handlePulseDeleted = ({ pulseId } = {}) => {
      if (!pulseId) return;
      setPulses((prev) => prev.filter((p) => p._id !== pulseId));
      setPendingPulses((prev) => prev.filter((p) => p._id !== pulseId));
    };

    socket.on("newPulse", handleNewPulse);
    socket.on("pulseDeleted", handlePulseDeleted);
    return () => {
      socket.off("newPulse", handleNewPulse);
      socket.off("pulseDeleted", handlePulseDeleted);
    };
  }, [detailId, myId, tab, topic, searchQuery, user?.following, socketConnected, loadTrendingTags]);

  const handleRevealPending = () => {
    setPulses((prev) => {
      const fresh = pendingPulses.filter(
        (p) => !prev.some((existing) => existing._id === p._id)
      );
      return [...fresh, ...prev];
    });
    setPendingPulses([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleTagClick = (tag) => {
    setSearchOpen(true);
    setSearchInput(`#${tag}`);
    setSearchQuery(`#${tag}`);
    if (window.scrollY > 280) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleMutedAuthor = (authorId, authorUsername) => {
    if (!authorId) return;
    setPulses((prev) =>
      prev.filter((p) => (p.author?._id || p.author)?.toString() !== authorId)
    );
    setPendingPulses((prev) =>
      prev.filter((p) => (p.author?._id || p.author)?.toString() !== authorId)
    );
    toast.success(`Muted @${authorUsername || "user"} in Pulse`, {
      action: {
        label: "Undo",
        onClick: async () => {
          try {
            await axios.post(
              apiUrl(`/api/v1/pulse/mute/${authorId}`),
              {},
              { withCredentials: true }
            );
            loadFeed(1);
            toast.success("Author unmuted.");
          } catch {
            toast.error("Unable to undo mute.");
          }
        },
      },
    });
  };

  // Scroll gently back to top when switching feed tab or topic while scrolled down
  const handleSelectTab = (nextTab) => {
    setTab(nextTab);
    if (window.scrollY > 280) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSelectTopic = (nextTopic) => {
    setTopic(nextTopic);
    if (window.scrollY > 280) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleCreated = (newPulse) => {
    if (newPulse?.hashtags?.length) loadTrendingTags();
    if (topic === "all" || topic === newPulse.topic) {
      setPulses((prev) =>
        prev.some((p) => p._id === newPulse._id) ? prev : [newPulse, ...prev]
      );
    } else {
      // Switch to the topic of the newly posted Pulse so user sees it right away
      handleSelectTopic(newPulse.topic);
    }
  };

  const handleUpdated = (updated) => {
    if (detailId) {
      setDetailPulse(updated);
      return;
    }
    setPulses((prev) =>
      prev.map((p) => (p._id === updated._id ? updated : p))
    );
  };

  const handleDeleted = (deletedId) => {
    if (detailId) {
      navigate("/pulse", { replace: true });
      return;
    }
    setPulses((prev) => prev.filter((p) => p._id !== deletedId));
  };

  return (
    <div className="max-w-[880px] xl:max-w-[960px] mx-auto px-3 sm:px-6 py-3 sm:py-6 space-y-3 sm:space-y-4">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 px-0.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {detailId && (
            <button
              type="button"
              onClick={() => navigate("/pulse")}
              className="size-9 rounded-full bg-[var(--surface)]/80 border border-[var(--border)]/70 flex items-center justify-center text-[var(--foreground)] cursor-pointer active:scale-95 transition-all"
              aria-label="Back to Pulse"
            >
              <ArrowLeft className="size-4.5" />
            </button>
          )}
          <div className="size-9 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)] shrink-0">
            <Zap className="size-4.5" strokeWidth={2.3} />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-[19px] sm:text-[21px] font-bold tracking-tight text-[var(--foreground)] leading-none">
              Nova Pulse
            </h1>
            <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5 truncate">
              Ideas. Conversations. Perspectives.
            </p>
          </div>
        </div>

        {!detailId && (
          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              if (searchOpen) {
                setSearchInput("");
                setSearchQuery("");
              }
            }}
            className={`size-9 rounded-full border flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
              searchOpen
                ? "bg-[var(--primary)]/15 border-[var(--primary)]/40 text-[var(--primary)]"
                : "bg-[var(--surface)]/80 border-[var(--border)]/70 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            }`}
            aria-label="Search Pulse"
          >
            {searchOpen ? <X className="size-4" /> : <Search className="size-4" />}
          </button>
        )}
      </header>

      {/* Single Thread Detail View (/pulse/:id) */}
      {detailId ? (
        loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="size-6 animate-spin text-[var(--primary)]" />
          </div>
        ) : error || !detailPulse ? (
          <div className="rounded-2xl bg-[var(--surface)]/70 border border-[var(--border)]/60 p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--foreground)]">
              {error || "Pulse not found."}
            </p>
            <button
              type="button"
              onClick={() => navigate("/pulse")}
              className="px-4 py-1.5 rounded-full bg-grad-btn text-white text-xs font-semibold cursor-pointer"
            >
              Back to Pulse
            </button>
          </div>
        ) : (
          <PulseCard
            pulse={detailPulse}
            onUpdated={handleUpdated}
            onDeleted={handleDeleted}
            onTopicClick={(t) => {
              setTopic(t);
              navigate("/pulse");
            }}
            onQuoteCreated={(createdQuote) => navigate(`/pulse/${createdQuote._id}`)}
            defaultExpandReplies
          />
        )
      ) : (
        <>
          {/* Search Input */}
          {searchOpen && (
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
              <input
                type="text"
                autoFocus
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search thoughts, discussions, or #hashtags…"
                className="w-full h-10 pl-10 pr-4 rounded-full bg-[var(--surface)] border border-[var(--border)]/75 text-[13.5px] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none focus:border-[var(--primary)]/60 focus-visible:!shadow-none"
              />
            </div>
          )}

          {/* Composer */}
          <PulseComposer onCreated={handleCreated} defaultTopic={topic} />

          {/* Feed Tabs */}
          <div className="flex items-center gap-5 border-b border-[var(--border)]/50 px-1">
            {FEED_TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTab(t.id)}
                  className={`relative pb-2.5 pt-1 inline-flex items-center gap-1.5 text-[13.5px] font-semibold transition-colors cursor-pointer outline-none focus-visible:!shadow-none ${
                    active
                      ? "text-[var(--foreground)]"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]/85"
                  }`}
                >
                  {Icon && <Icon className={`size-3.5 ${active ? "text-[var(--primary)]" : ""}`} />}
                  <span>{t.label}</span>
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 -bottom-px h-[2.5px] rounded-full transition-all duration-200 ${
                      active
                        ? "bg-[var(--primary)] opacity-100 scale-x-100"
                        : "bg-[var(--primary)] opacity-0 scale-x-50"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Horizontal Topic Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[{ id: "all", label: "All Topics" }, ...PULSE_TOPICS].map((t) => {
              const active = topic === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTopic(t.id)}
                  className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                    active
                      ? "bg-[var(--primary)]/15 border-[var(--primary)]/50 text-[var(--primary)]"
                      : "bg-[var(--surface)]/70 border-[var(--border)]/65 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {t.id === "all" ? t.label : `#${t.label}`}
                </button>
              );
            })}
          </div>

          {/* Trending Pulse Hashtags Strip */}
          {trendingTags.length > 0 && !searchQuery && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-0.5 py-0.5">
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] shrink-0">
                <Flame className="size-3 text-amber-400" />
                Trending
              </span>
              {trendingTags.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() => handleTagClick(item.tag)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface)]/65 hover:bg-[var(--primary)]/12 border border-[var(--border)]/55 hover:border-[var(--primary)]/35 text-[11px] font-medium text-[var(--foreground)]/90 whitespace-nowrap transition-colors cursor-pointer shrink-0"
                >
                  <Hash className="size-3 text-[var(--primary)]" />
                  <span>{item.tag}</span>
                  <span className="text-[10px] text-[var(--muted-foreground)] tabular-nums">
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Live "New Pulses" Pill (appears without yanking scroll position) */}
          {pendingPulses.length > 0 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleRevealPending}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-grad-btn text-white text-xs font-semibold shadow-lg shadow-[var(--primary)]/25 hover:brightness-110 active:scale-95 transition-all cursor-pointer animate-in fade-in slide-in-from-top-2 duration-200"
              >
                <ArrowUp className="size-3.5" />
                <span>
                  {pendingPulses.length} new{" "}
                  {pendingPulses.length === 1 ? "Pulse" : "Pulses"}
                </span>
              </button>
            </div>
          )}

          {/* Feed List */}
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl bg-[var(--surface)]/60 border border-[var(--border)]/50 p-4 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-full skeleton" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3 w-32 rounded-full skeleton" />
                      <div className="h-2.5 w-20 rounded-full skeleton" />
                    </div>
                  </div>
                  <div className="h-3 w-full rounded-full skeleton" />
                  <div className="h-3 w-3/4 rounded-full skeleton" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl bg-[var(--surface)]/70 border border-[var(--border)]/60 p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-[var(--foreground)]">{error}</p>
              <button
                type="button"
                onClick={() => loadFeed(1)}
                className="px-4 py-1.5 rounded-full bg-grad-btn text-white text-xs font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : pulses.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface)]/65 border border-[var(--border)]/60 p-10 text-center space-y-2">
              <div className="mx-auto size-12 rounded-2xl bg-[var(--surface-2)] flex items-center justify-center text-[var(--primary)]">
                <Zap className="size-5" />
              </div>
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {searchQuery
                  ? `No Pulses found for "${searchQuery}"`
                  : tab === "following"
                    ? "Your Following Pulse feed is quiet"
                    : "Be the first to spark a conversation"}
              </p>
              <p className="text-xs text-[var(--muted-foreground)] max-w-xs mx-auto">
                Share a quick thought, start a discussion, or drop a poll above!
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pulses.map((p) => (
                <PulseCard
                  key={p._id}
                  pulse={p}
                  onUpdated={handleUpdated}
                  onDeleted={handleDeleted}
                  onTopicClick={(t) => setTopic(t)}
                  onMutedAuthor={handleMutedAuthor}
                  onQuoteCreated={handleCreated}
                />
              ))}

              {hasMore && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => loadFeed(page + 1)}
                    disabled={loadingMore}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--surface)]/80 hover:bg-[var(--surface-2)] border border-[var(--border)]/70 text-xs font-semibold text-[var(--foreground)] cursor-pointer disabled:opacity-50"
                  >
                    {loadingMore && <Loader2 className="size-3.5 animate-spin" />}
                    <span>Load more</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PulsePage;
