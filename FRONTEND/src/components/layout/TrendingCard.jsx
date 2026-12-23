import React, { useEffect, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TrendingUp } from "lucide-react";
import {
  fetchExploreCached,
  getExploreCacheSnapshot,
} from "@/lib/exploreCache";

/* Deterministic smooth-ish sparkline curve derived from tag string + rank */
function buildSparklinePoints(seedStr, width = 56, height = 22) {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const steps = 6;
  const pts = [];
  for (let i = 0; i < steps; i++) {
    hash = Math.imul(hash ^ (i + 17), 16777619);
    const rand = ((hash >>> 0) % 100) / 100; // 0..1
    const baseTrend = 0.22 + (i / (steps - 1)) * 0.58; // gentle upward slope
    const jitter = (rand - 0.5) * 0.34;
    const normY = Math.max(0.12, Math.min(0.95, baseTrend + jitter));
    const x = (i / (steps - 1)) * width;
    const y = height - normY * (height - 4) - 2;
    pts.push({ x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) });
  }
  return pts;
}

const MiniSparkline = ({ tag, altColor }) => {
  const uid = useId().replace(/:/g, "");
  const gradId = `nova-spark-${uid}`;
  const width = 56;
  const height = 22;
  const pts = buildSparklinePoints(tag, width, height);
  const lineD = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
    .join(" ");
  const areaD = `${lineD} L${width},${height} L0,${height} Z`;
  const strokeVar = altColor ? "var(--accent)" : "var(--primary)";

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      className="shrink-0 opacity-85 group-hover:opacity-100 transition-opacity duration-200"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeVar} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeVar} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradId})`} />
      <path
        d={lineD}
        stroke={strokeVar}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

const TrendingCard = () => {
  const navigate = useNavigate();
  const snapshot = getExploreCacheSnapshot();
  const [tags, setTags] = useState(() =>
    (snapshot?.trendingTags || []).slice(0, 4)
  );
  const [loading, setLoading] = useState(!snapshot);

  useEffect(() => {
    let active = true;
    fetchExploreCached()
      .then((data) => {
        if (!active) return;
        setTags((data.trendingTags || []).slice(0, 4));
      })
      .catch(() => {
        // Keep silent if explore fails; card simply stays hidden when empty
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (!loading && tags.length === 0) return null;

  return (
    <div className="nvs2-right-card">
      <div className="p-2.5">
        {/* Header */}
        <div className="flex items-center justify-between px-1.5 pb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-flex size-6 items-center justify-center rounded-lg bg-[var(--primary)]/12 text-[var(--primary)] shrink-0"
              aria-hidden="true"
            >
              <TrendingUp className="size-3.5" strokeWidth={2.2} />
            </span>
            <h2 className="text-[13px] font-semibold tracking-tight text-[var(--foreground)] truncate">
              Trending on Nova
            </h2>
          </div>

          <Link
            to="/explore"
            className="text-[11px] font-medium text-[var(--muted-foreground)] hover:text-[var(--primary)] transition-colors duration-200 shrink-0"
          >
            See all
          </Link>
        </div>

        {/* Rows */}
        {loading ? (
          <div className="space-y-2 px-1.5 py-1">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="flex items-center justify-between py-1">
                <div className="space-y-1.5">
                  <div className="h-3 w-24 rounded-full skeleton" />
                  <div className="h-2.5 w-16 rounded-full skeleton" />
                </div>
                <div className="h-5 w-14 rounded-md skeleton" />
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]/40">
            {tags.map((item, idx) => (
              <button
                key={item.tag}
                type="button"
                onClick={() =>
                  navigate(`/explore/tags/${encodeURIComponent(item.tag)}`)
                }
                className="group w-full flex items-center justify-between gap-2.5 px-2 py-2.5 rounded-xl text-left transition-colors duration-200 hover:bg-[var(--surface-2)]/70 outline-none focus-visible:!shadow-none focus-visible:bg-[var(--surface-2)]/80 cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-[var(--foreground)] truncate leading-snug group-hover:text-[var(--primary)] transition-colors duration-200">
                    #{item.tag}
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5 leading-none">
                    {item.count > 0
                      ? `${item.count} ${item.count === 1 ? "post" : "posts"}`
                      : "Explore topic"}
                  </p>
                </div>

                <MiniSparkline tag={item.tag} altColor={idx % 2 === 1} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default TrendingCard;
