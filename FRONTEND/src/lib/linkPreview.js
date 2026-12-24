import axios from "axios";
import { apiUrl } from "@/lib/api";

const URL_REGEX = /https?:\/\/[^\s<>"'`]+/gi;
const NOVA_INTERNAL_LINK_RE = /\/(?:post|pulse)\/[a-f0-9]{24}(?:[/?#]|$)/i;

const clientCache = new Map();
const inFlight = new Map();
const MAX_CLIENT_CACHE = 120;

export function extractFirstUrl(text = "") {
  if (!text || typeof text !== "string") return null;
  const matches = text.match(URL_REGEX);
  if (!matches) return null;

  for (const raw of matches) {
    const cleaned = raw.replace(/[.,!?;:)\]]+$/g, "");
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      // Skip internal Nova post/pulse shares (already rendered by native cards)
      const isSameOrigin =
        typeof window !== "undefined" && parsed.origin === window.location.origin;
      if (isSameOrigin && NOVA_INTERNAL_LINK_RE.test(parsed.pathname)) continue;
      if (NOVA_INTERNAL_LINK_RE.test(parsed.pathname) && /nova/i.test(parsed.hostname)) {
        continue;
      }
      return parsed.href;
    } catch {
      continue;
    }
  }
  return null;
}

export async function fetchLinkPreview(url) {
  if (!url) return null;
  if (clientCache.has(url)) return clientCache.get(url);
  if (inFlight.has(url)) return inFlight.get(url);

  const req = axios
    .get(apiUrl(`/api/v1/link-preview?url=${encodeURIComponent(url)}`), {
      withCredentials: true,
    })
    .then((res) => {
      const preview = res.data?.success ? res.data.preview || null : null;
      if (clientCache.size >= MAX_CLIENT_CACHE) {
        const oldest = clientCache.keys().next().value;
        if (oldest) clientCache.delete(oldest);
      }
      clientCache.set(url, preview);
      return preview;
    })
    .catch(() => {
      clientCache.set(url, null);
      return null;
    })
    .finally(() => {
      inFlight.delete(url);
    });

  inFlight.set(url, req);
  return req;
}
