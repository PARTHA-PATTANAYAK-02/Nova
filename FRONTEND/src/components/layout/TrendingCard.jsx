import React, { useEffect, useId, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TrendingUp } from "lucide-react";
import {
  fetchExploreCached,
  getExploreCacheSnapshot,
} from "@/lib/exploreCache";

/* Renders a real 7-day daily post activity sparkline (zero fake/random data) */
const MiniSparkline = ({ series = [], altColor }) => {
  const uid = useId().replace(/:/g, "");
  const gradId = `nova-spark-${uid}`;
  const width = 58;
  const height = 22;
  const padX = 2;
  const padTop = 3;
  const padBottom = 3;

  const data = series.length === 7 ? series : [0, 0, 0, 0, 0, 0, 0];
  const maxVal = Math.max(...data, 1);
  const hasActivity = data.some((v) => v > 0);

  const pts = data.map((val, i) => {
    const x = padX + (i / (data.length - 1)) * (width - padX * 2);
    const ratio = hasActivity ? val / maxVal : 0;
    const y = height - padBottom - ratio * (height - padTop - padBottom);
    return {
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1)),
      val,
    };
  });

  const lineD = pts
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
    .join(" ");
  const areaD = `${lineD} L${pts[pts.length - 1].x},${height - padBottom} L${pts[0].x},${height - padBottom} Z`;
  const strokeVar = altColor ? "var(--accent)" : "var(--primary)";
  const weekTotal = data.reduce((sum, v) => sum + v, 0);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      className="shrink-0 opacity-90 group-hover:opacity-100 transition-opacity duration-200"
      aria-label={`${weekTotal} ${weekTotal === 1 ? "post" : "posts"} in the last 7 days`}
    >
      <title>{`${weekTotal} ${weekTotal === 1 ? "post" : "posts"} in last 7 days`}</title>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeVar} stopOpacity="0.32" />
          <stop offset="100%" stopColor={strokeVar} stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Subtle baseline */}
      <line
        x1={padX}
        y1={height - padBottom}
        x2={width - padX}
        y2={height - padBottom}
        stroke="var(--border)"
        strokeWidth="1"
        strokeOpacity="0.55"
      />
      {hasActivity && <path d={areaD} fill={`url(#${gradId})`} />}
      <path
        d={lineD}
        stroke={strokeVar}
        strokeWidth="1.65"
        strokeOpacity={hasActivity ? 1 : 0.35}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pts.map(
        (p, i) =>
          p.val > 0 && (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r="2.1"
              fill={strokeVar}
            />
          )
      )}
    </svg>
  );
};

const TrendingCard = () => {
  const navigate = useNavigate();
  const snapshot = getExploreCacheSnapshot();
  const [tags, setTags] = useState(() =>
    (snapshot?.trendingTags || []).filter((t) => t.recentCount > 0).slice(0, 4)
  );
  const [loading, setLoading] = useState(!snapshot);

  useEffect(() => {
    let active = true;
    fetchExploreCached()
      .then((data) => {
        if (!active) return;
        setTags(
          (data.trendingTags || []).filter((t) => t.recentCount > 0).slice(0, 4)
        );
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
                    {`${item.recentCount} ${item.recentCount === 1 ? "post" : "posts"} this week`}
                  </p>
                </div>

                <MiniSparkline series={item.series} altColor={idx % 2 === 1} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default TrendingCard;
