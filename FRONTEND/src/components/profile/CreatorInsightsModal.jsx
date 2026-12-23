import React, { useEffect, useMemo, useState } from "react";
// eslint-disable-next-line no-unused-vars -- used in JSX as <motion.*>
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  Calendar,
  ExternalLink,
  Flame,
  Hash,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Repeat2,
  TrendingUp,
  Video,
  X,
} from "lucide-react";
import { useBackButtonClose } from "@/hooks/useBackButtonClose";

const RANGES = [
  { id: "7d", label: "7D", days: 7 },
  { id: "30d", label: "30D", days: 30 },
  { id: "all", label: "All Time", days: null },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function fmtNum(n) {
  const num = Number(n) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

function getPostStats(post) {
  const likes = Array.isArray(post?.likes) ? post.likes.length : 0;
  const comments = Array.isArray(post?.comments) ? post.comments.length : 0;
  const reposts = Array.isArray(post?.reposts) ? post.reposts.length : 0;
  return { likes, comments, reposts, total: likes + comments + reposts };
}

function extractTags(caption) {
  const matches = String(caption || "").match(/#([A-Za-z0-9_]+)/g);
  if (!matches) return [];
  return [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
}

const CreatorInsightsModal = ({ isOpen, onClose, userProfile }) => {
  const navigate = useNavigate();
  const [rangeId, setRangeId] = useState("30d");
  const [hoveredBar, setHoveredBar] = useState(null);

  useBackButtonClose(Boolean(isOpen), onClose);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const analytics = useMemo(() => {
    const allPosts = (Array.isArray(userProfile?.posts) ? userProfile.posts : []).filter(
      (p) => p && typeof p === "object"
    );
    const range = RANGES.find((r) => r.id === rangeId) || RANGES[1];
    const cutoffMs = range.days ? Date.now() - range.days * 24 * 60 * 60 * 1000 : 0;

    const posts = cutoffMs
      ? allPosts.filter((p) => {
          const ts = p.createdAt ? new Date(p.createdAt).getTime() : 0;
          return ts >= cutoffMs;
        })
      : allPosts;

    let totalLikes = 0;
    let totalComments = 0;
    let totalReposts = 0;
    let photoCount = 0;
    let videoCount = 0;
    let topPost = null;
    let topScore = -1;

    const dayBuckets = new Map();
    const weekdayEngagement = Array(7).fill(0);
    const tagMap = new Map();

    posts.forEach((p) => {
      const s = getPostStats(p);
      totalLikes += s.likes;
      totalComments += s.comments;
      totalReposts += s.reposts;

      const isVideo =
        p.mediaType === "video" ||
        (typeof p.image === "string" && p.image.includes("/video/"));
      if (isVideo) videoCount += 1;
      else photoCount += 1;

      if (s.total > topScore) {
        topScore = s.total;
        topPost = { ...p, _stats: s };
      }

      if (p.createdAt) {
        const dt = new Date(p.createdAt);
        weekdayEngagement[dt.getDay()] += s.total;
      }

      extractTags(p.caption).forEach((tag) => {
        const prev = tagMap.get(tag) || { tag, posts: 0, engagement: 0 };
        prev.posts += 1;
        prev.engagement += s.total;
        tagMap.set(tag, prev);
      });
    });

    const totalEngagement = totalLikes + totalComments + totalReposts;
    const avgPerPost = posts.length > 0 ? (totalEngagement / posts.length).toFixed(1) : "0";
    const followersCount = Array.isArray(userProfile?.followers)
      ? userProfile.followers.length
      : 0;
    const engRate =
      posts.length > 0 && followersCount > 0
        ? (((totalEngagement / posts.length) / followersCount) * 100).toFixed(1)
        : null;

    // Build chart bars (7 daily bars for 7D, 10 grouped bars for 30D, or last 6 months for All Time)
    let chartBars = [];
    if (rangeId === "7d") {
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - i);
        const key = d.toISOString().slice(0, 10);
        dayBuckets.set(key, {
          key,
          label: WEEKDAYS[d.getDay()],
          fullLabel: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
          posts: 0,
          engagement: 0,
        });
      }
      posts.forEach((p) => {
        if (!p.createdAt) return;
        const key = new Date(p.createdAt).toISOString().slice(0, 10);
        const bucket = dayBuckets.get(key);
        if (bucket) {
          bucket.posts += 1;
          bucket.engagement += getPostStats(p).total;
        }
      });
      chartBars = Array.from(dayBuckets.values());
    } else if (rangeId === "30d") {
      const bins = [];
      for (let i = 5; i >= 0; i--) {
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        end.setDate(end.getDate() - i * 5);
        const start = new Date(end);
        start.setDate(start.getDate() - 4);
        start.setHours(0, 0, 0, 0);
        bins.push({
          key: `bin-${i}`,
          startMs: start.getTime(),
          endMs: end.getTime(),
          label: start.toLocaleDateString("en-US", { month: "short", day: "numeric" }).replace(" ", " "),
          fullLabel: `${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${end.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
          posts: 0,
          engagement: 0,
        });
      }
      posts.forEach((p) => {
        if (!p.createdAt) return;
        const ts = new Date(p.createdAt).getTime();
        const bin = bins.find((b) => ts >= b.startMs && ts <= b.endMs);
        if (bin) {
          bin.posts += 1;
          bin.engagement += getPostStats(p).total;
        }
      });
      chartBars = bins;
    } else {
      const months = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setDate(1);
        d.setMonth(d.getMonth() - i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        months.push({
          key,
          label: d.toLocaleDateString("en-US", { month: "short" }),
          fullLabel: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
          posts: 0,
          engagement: 0,
        });
      }
      posts.forEach((p) => {
        if (!p.createdAt) return;
        const d = new Date(p.createdAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const m = months.find((x) => x.key === key);
        if (m) {
          m.posts += 1;
          m.engagement += getPostStats(p).total;
        }
      });
      chartBars = months;
    }

    const maxBarVal = Math.max(1, ...chartBars.map((b) => b.engagement));

    const topTags = Array.from(tagMap.values())
      .sort((a, b) => b.engagement - a.engagement || b.posts - a.posts)
      .slice(0, 5);

    const bestDayIdx = weekdayEngagement.indexOf(Math.max(...weekdayEngagement));
    const peakDay =
      weekdayEngagement[bestDayIdx] > 0 ? WEEKDAYS[bestDayIdx] : "—";

    return {
      postCount: posts.length,
      totalEngagement,
      totalLikes,
      totalComments,
      totalReposts,
      avgPerPost,
      engRate,
      photoCount,
      videoCount,
      topPost,
      chartBars,
      maxBarVal,
      topTags,
      peakDay,
      followersCount,
    };
  }, [userProfile?.posts, userProfile?.followers, rangeId]);

  const handleOpenPost = (postId) => {
    if (!postId) return;
    onClose?.();
    navigate(`/post/${postId}`);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="insights-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="fixed inset-0 z-[10050] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Creator Insights"
        >
          <motion.div
            key="insights-modal"
            initial={{ opacity: 0, scale: 0.9, y: 22, filter: "blur(4px)" }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              filter: "blur(0px)",
              transition: { type: "spring", stiffness: 360, damping: 28, mass: 0.85 },
            }}
            exit={{
              opacity: 0,
              scale: 0.92,
              y: 18,
              filter: "blur(4px)",
              transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[680px] max-h-[90dvh] flex flex-col rounded-3xl border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] shadow-2xl overflow-hidden will-change-transform"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]/60 shrink-0">
              <div className="flex items-center gap-3">
                <div className="size-9 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/25 flex items-center justify-center text-[var(--primary)]">
                  <BarChart3 className="size-4.5" />
                </div>
                <div>
                  <h2 className="text-base font-bold leading-tight">Creator Insights</h2>
                  <p className="text-[11.5px] text-[var(--muted-foreground)]">
                    @{userProfile?.username || "you"} · {analytics.followersCount} followers
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center p-0.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)]">
                  {RANGES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setRangeId(r.id);
                        setHoveredBar(null);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                        rangeId === r.id
                          ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm"
                          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close insights"
                  className="size-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 scroll-hide">
              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    label: "Engagement",
                    value: fmtNum(analytics.totalEngagement),
                    sub: `${analytics.avgPerPost} avg / post`,
                    icon: Flame,
                    color: "text-amber-400",
                  },
                  {
                    label: "Total Likes",
                    value: fmtNum(analytics.totalLikes),
                    sub: `${analytics.postCount} posts`,
                    icon: Heart,
                    color: "text-rose-400",
                  },
                  {
                    label: "Comments",
                    value: fmtNum(analytics.totalComments),
                    sub: `${fmtNum(analytics.totalReposts)} reposts`,
                    icon: MessageCircle,
                    color: "text-[var(--primary)]",
                  },
                  {
                    label: "Eng. Rate",
                    value: analytics.engRate !== null ? `${analytics.engRate}%` : "—",
                    sub: "per post / follower",
                    icon: TrendingUp,
                    color: "text-emerald-400",
                  },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div
                      key={kpi.label}
                      className="p-3 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[var(--muted-foreground)]">
                          {kpi.label}
                        </span>
                        <Icon className={`size-3.5 ${kpi.color}`} />
                      </div>
                      <p className="text-xl font-bold tabular-nums leading-tight">
                        {kpi.value}
                      </p>
                      <p className="text-[10.5px] text-[var(--muted-foreground)] truncate">
                        {kpi.sub}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Activity Bar Chart */}
              <div className="p-4 rounded-2xl bg-[var(--surface-2)]/45 border border-[var(--border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Engagement Activity
                    </h3>
                    <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                      {hoveredBar
                        ? `${hoveredBar.fullLabel}: ${hoveredBar.engagement} interactions · ${hoveredBar.posts} posts`
                        : "Hover or tap a bar for details"}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)] text-[10.5px] font-semibold text-[var(--foreground)]">
                    <Calendar className="size-3 text-[var(--primary)]" />
                    <span>Peak: {analytics.peakDay}</span>
                  </div>
                </div>

                <div className="h-36 flex items-end justify-between gap-2 pt-3 px-1">
                  {analytics.chartBars.map((bar) => {
                    const pct =
                      bar.engagement > 0
                        ? Math.max(10, Math.round((bar.engagement / analytics.maxBarVal) * 100))
                        : 4;
                    const isHovered = hoveredBar?.key === bar.key;
                    return (
                      <div
                        key={bar.key}
                        onMouseEnter={() => setHoveredBar(bar)}
                        onMouseLeave={() => setHoveredBar(null)}
                        onClick={() => setHoveredBar(isHovered ? null : bar)}
                        className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer group"
                      >
                        <span
                          className={`text-[10px] font-semibold tabular-nums transition-opacity ${
                            isHovered || bar.engagement > 0
                              ? "opacity-100 text-[var(--foreground)]"
                              : "opacity-0"
                          }`}
                        >
                          {bar.engagement > 0 ? fmtNum(bar.engagement) : ""}
                        </span>
                        <div className="w-full max-w-[44px] flex-1 flex items-end">
                          <motion.div
                            initial={{ height: 0 }}
                            animate={{ height: `${pct}%` }}
                            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                            className={`w-full rounded-t-xl transition-all ${
                              bar.engagement > 0
                                ? isHovered
                                  ? "bg-grad-btn brightness-115 shadow-[0_0_16px_-2px_var(--glow-strong)]"
                                  : "bg-grad-btn opacity-85 group-hover:opacity-100"
                                : "bg-[var(--border)]/60"
                            }`}
                          />
                        </div>
                        <span className="text-[10px] font-medium text-[var(--muted-foreground)] truncate max-w-full">
                          {bar.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Top Performing Post + Content Split */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-[var(--surface-2)]/45 border border-[var(--border)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                      Top Performing Post
                    </h3>
                    {analytics.topPost && (
                      <button
                        type="button"
                        onClick={() => handleOpenPost(analytics.topPost._id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                      >
                        <span>View</span>
                        <ExternalLink className="size-3" />
                      </button>
                    )}
                  </div>

                  {analytics.topPost ? (
                    <button
                      type="button"
                      onClick={() => handleOpenPost(analytics.topPost._id)}
                      className="w-full flex items-center gap-3 p-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)]/45 transition-all text-left cursor-pointer"
                    >
                      {analytics.topPost.image && (
                        <div className="size-14 rounded-xl overflow-hidden bg-black/40 shrink-0 border border-[var(--border)]">
                          {analytics.topPost.mediaType === "video" ||
                          analytics.topPost.image.includes("/video/") ? (
                            <video
                              src={analytics.topPost.image}
                              className="size-full object-cover"
                              muted
                              playsInline
                            />
                          ) : (
                            <img
                              src={analytics.topPost.image}
                              alt="Top post"
                              className="size-full object-cover"
                            />
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-medium text-[var(--foreground)] line-clamp-2">
                          {analytics.topPost.caption || "Untitled post"}
                        </p>
                        <div className="flex items-center gap-3 text-[11px] text-[var(--muted-foreground)] tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Heart className="size-3 text-rose-400" />
                            {analytics.topPost._stats.likes}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="size-3 text-[var(--primary)]" />
                            {analytics.topPost._stats.comments}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Repeat2 className="size-3 text-emerald-400" />
                            {analytics.topPost._stats.reposts}
                          </span>
                        </div>
                      </div>
                    </button>
                  ) : (
                    <p className="text-xs text-[var(--muted-foreground)] py-4 text-center">
                      No posts in this time range yet.
                    </p>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-[var(--surface-2)]/45 border border-[var(--border)] space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Content Mix
                  </h3>
                  <div className="space-y-2 pt-0.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[var(--foreground)] font-medium">
                        <ImageIcon className="size-3.5 text-[var(--primary)]" />
                        Photos
                      </span>
                      <span className="tabular-nums font-bold">{analytics.photoCount}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[var(--foreground)] font-medium">
                        <Video className="size-3.5 text-cyan-400" />
                        Videos
                      </span>
                      <span className="tabular-nums font-bold">{analytics.videoCount}</span>
                    </div>
                    <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--surface)] border border-[var(--border)] flex mt-2">
                      {analytics.postCount > 0 && (
                        <>
                          <div
                            style={{
                              width: `${(analytics.photoCount / analytics.postCount) * 100}%`,
                            }}
                            className="h-full bg-[var(--primary)] transition-all"
                          />
                          <div
                            style={{
                              width: `${(analytics.videoCount / analytics.postCount) * 100}%`,
                            }}
                            className="h-full bg-cyan-400 transition-all"
                          />
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Top Hashtags */}
              {analytics.topTags.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-[var(--surface-2)]/45 border border-[var(--border)] space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Best Performing Hashtags
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {analytics.topTags.map((t) => (
                      <button
                        key={t.tag}
                        type="button"
                        onClick={() => {
                          onClose?.();
                          navigate(`/explore/tags/${encodeURIComponent(t.tag)}`);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)]/50 text-xs transition-all cursor-pointer"
                      >
                        <Hash className="size-3 text-[var(--primary)]" />
                        <span className="font-semibold">{t.tag}</span>
                        <span className="text-[10.5px] text-[var(--muted-foreground)] tabular-nums">
                          {t.engagement} eng · {t.posts}p
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CreatorInsightsModal;
