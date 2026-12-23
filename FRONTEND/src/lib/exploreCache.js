import axios from "axios";
import { apiUrl } from "@/lib/api";

const CACHE_TTL_MS = 3 * 60 * 1000;

let cachedPayload = null;
let fetchedAt = 0;
let inflightPromise = null;

function normalizeTags(raw = []) {
  return raw
    .map((item) => {
      if (typeof item === "string") {
        return {
          tag: item.replace(/^#/, "").trim(),
          count: 0,
          recentCount: 0,
          series: [0, 0, 0, 0, 0, 0, 0],
        };
      }
      const rawSeries = Array.isArray(item?.series) ? item.series.slice(-7) : [];
      while (rawSeries.length < 7) rawSeries.unshift(0);
      return {
        tag: String(item?.tag || "").replace(/^#/, "").trim(),
        count: Number(item?.count || 0),
        recentCount: Number(item?.recentCount || 0),
        series: rawSeries.map((n) => Math.max(0, Number(n) || 0)),
      };
    })
    .filter((item) => item.tag.length > 0);
}

/**
 * Fetches `/api/v1/post/explore` with a 3-minute shared module cache and
 * in-flight deduplication so RightSidebar TrendingCard and Feed Discover tab
 * share one network call.
 */
export async function fetchExploreCached({ force = false } = {}) {
  const now = Date.now();
  if (!force && cachedPayload && now - fetchedAt < CACHE_TTL_MS) {
    return cachedPayload;
  }
  if (!force && inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = axios
    .get(apiUrl("/api/v1/post/explore"), { withCredentials: true })
    .then((res) => {
      if (!res.data?.success) {
        throw new Error(res.data?.message || "Failed to load explore feed");
      }
      const payload = {
        posts: Array.isArray(res.data.posts) ? res.data.posts : [],
        trendingTags: normalizeTags(res.data.trendingTags),
      };
      cachedPayload = payload;
      fetchedAt = Date.now();
      return payload;
    })
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function getExploreCacheSnapshot() {
  return cachedPayload;
}
