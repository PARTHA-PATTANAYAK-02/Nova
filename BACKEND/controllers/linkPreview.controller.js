import dns from "node:dns/promises";
import net from "node:net";

const MAX_CACHE_ENTRIES = 200;
const SUCCESS_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FAIL_TTL_MS = 15 * 60 * 1000; // 15 minutes
const FETCH_TIMEOUT_MS = 4500;
const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 180 * 1024; // Stop reading early once <head> or 180KB arrives
const RATE_WINDOW_MS = 60 * 1000;
const MAX_REQ_PER_MIN = 40;

const previewCache = new Map();
const inFlightMap = new Map();
const rateMap = new Map();

function setCache(key, data, ttlMs) {
  if (previewCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = previewCache.keys().next().value;
    if (oldestKey) previewCache.delete(oldestKey);
  }
  previewCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function checkRateLimit(userId) {
  const key = String(userId || "anon");
  const now = Date.now();
  const timestamps = (rateMap.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= MAX_REQ_PER_MIN) {
    rateMap.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateMap.set(key, timestamps);
  return true;
}

function isPrivateIp(ip) {
  if (!ip) return true;
  const normalized = ip.toLowerCase().trim();

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (normalized.startsWith("::ffff:")) {
    return isPrivateIp(normalized.slice(7));
  }

  const version = net.isIP(normalized);
  if (version === 4) {
    const parts = normalized.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (version === 6) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ULA
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) {
      return true; // link-local
    }
    if (normalized.startsWith("ff")) return true; // multicast
    return false;
  }

  return true;
}

async function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("INVALID_URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("UNSUPPORTED_PROTOCOL");
  }
  if (parsed.username || parsed.password) {
    throw new Error("FORBIDDEN_URL");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("PRIVATE_HOST");
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error("PRIVATE_IP");
    return parsed;
  }

  let records = [];
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error("DNS_FAILED");
  }

  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error("PRIVATE_IP");
  }

  return parsed;
}

function decodeHtmlEntities(str = "") {
  return String(str)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#0*39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseAttributes(tag = "") {
  const attrs = {};
  const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const match of tag.matchAll(re)) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

function resolveHttpUrl(candidate, baseUrl) {
  if (!candidate) return "";
  try {
    const resolved = new URL(candidate, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return "";
    return resolved.href;
  } catch {
    return "";
  }
}

function cleanDomain(urlStr) {
  try {
    return new URL(urlStr).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

function extractYouTubeVideoId(urlStr) {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.replace(/^www\.|^m\./i, "").toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      if (u.pathname === "/watch") {
        const id = u.searchParams.get("v");
        return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
      const match = u.pathname.match(/^\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})/);
      if (match) return match[1];
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchYouTubePreview(urlStr, videoId) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(urlStr)}&format=json`;
    const res = await fetch(oembedUrl, {
      signal: controller.signal,
      headers: { "User-Agent": "NovaLinkPreview/1.0" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const title = String(data?.title || "").trim().slice(0, 160);
    if (!title) return null;
    return {
      url: urlStr,
      domain: "youtube.com",
      siteName: "YouTube",
      title,
      description: data?.author_name ? `by ${data.author_name}` : "Watch on YouTube",
      image:
        resolveHttpUrl(data?.thumbnail_url, urlStr) ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      favicon: "https://www.youtube.com/favicon.ico",
      kind: "video",
    };
  } catch {
    return {
      url: urlStr,
      domain: "youtube.com",
      siteName: "YouTube",
      title: "YouTube Video",
      description: "Watch on YouTube",
      image: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      favicon: "https://www.youtube.com/favicon.ico",
      kind: "video",
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchWithSafeRedirects(initialUrl) {
  let currentUrl = initialUrl;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      await assertSafePublicUrl(currentUrl);
      const res = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; NovaLinkPreview/1.0; +https://nova.app)",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "Accept-Language": "en-US,en;q=0.8",
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc || hop === MAX_REDIRECTS) throw new Error("TOO_MANY_REDIRECTS");
        currentUrl = new URL(loc, currentUrl).href;
        continue;
      }

      if (!res.ok) throw new Error(`HTTP_${res.status}`);

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (
        !contentType.includes("text/html") &&
        !contentType.includes("application/xhtml+xml")
      ) {
        throw new Error("NOT_HTML");
      }

      // Stream only up to MAX_HTML_BYTES (or stop as soon as </head> closes)
      const reader = res.body?.getReader?.();
      let html = "";
      if (reader) {
        const decoder = new TextDecoder("utf-8", { fatal: false });
        let bytesRead = 0;
        while (bytesRead < MAX_HTML_BYTES) {
          const { done, value } = await reader.read();
          if (done) break;
          bytesRead += value.byteLength;
          html += decoder.decode(value, { stream: true });
          if (/<\/head\s*>/i.test(html)) {
            await reader.cancel().catch(() => {});
            break;
          }
        }
        html += decoder.decode();
      } else {
        html = (await res.text()).slice(0, MAX_HTML_BYTES);
      }

      return { finalUrl: currentUrl, html };
    }
    throw new Error("TOO_MANY_REDIRECTS");
  } finally {
    clearTimeout(timeout);
  }
}

function parseHtmlPreview(html, finalUrl) {
  const headMatch = html.match(/<head[\s\S]*?<\/head>/i);
  const snippet = headMatch ? headMatch[0] : html.slice(0, MAX_HTML_BYTES);

  const meta = {};
  for (const match of snippet.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    const key = (attrs.property || attrs.name || "").toLowerCase();
    const content = attrs.content || "";
    if (key && content && !meta[key]) {
      meta[key] = content;
    }
  }

  let rawTitle = meta["og:title"] || meta["twitter:title"] || "";
  if (!rawTitle) {
    const titleMatch = snippet.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) rawTitle = decodeHtmlEntities(titleMatch[1]);
  }

  const rawDesc =
    meta["og:description"] ||
    meta["twitter:description"] ||
    meta.description ||
    "";

  const rawImage =
    meta["og:image"] ||
    meta["og:image:url"] ||
    meta["og:image:secure_url"] ||
    meta["twitter:image"] ||
    meta["twitter:image:src"] ||
    "";

  let favicon = "";
  for (const match of snippet.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = parseAttributes(match[0]);
    const rel = (attrs.rel || "").toLowerCase();
    if (rel.includes("icon") && attrs.href) {
      favicon = resolveHttpUrl(attrs.href, finalUrl);
      if (favicon) break;
    }
  }
  if (!favicon) {
    try {
      favicon = new URL("/favicon.ico", finalUrl).href;
    } catch {
      favicon = "";
    }
  }

  const domain = cleanDomain(finalUrl);
  const title = rawTitle.slice(0, 160).trim();
  const description = rawDesc.slice(0, 260).trim();
  const image = resolveHttpUrl(rawImage, finalUrl);
  const siteName = (meta["og:site_name"] || domain).slice(0, 60).trim();

  if (!title && !description && !image) return null;

  return {
    url: finalUrl,
    domain,
    siteName: siteName || domain,
    title: title || domain,
    description,
    image,
    favicon,
    kind: domain.includes("github.com") ? "repo" : "link",
  };
}

export const getLinkPreview = async (req, res) => {
  try {
    if (!checkRateLimit(req.id)) {
      return res.status(429).json({
        success: false,
        message: "Too many link preview requests.",
      });
    }

    const rawUrl = String(req.query.url || "").trim();
    if (!rawUrl || rawUrl.length > 2048) {
      return res.status(400).json({ success: false, message: "Valid URL is required." });
    }

    let normalizedUrl;
    try {
      const parsed = await assertSafePublicUrl(rawUrl);
      normalizedUrl = parsed.href;
    } catch {
      return res.status(400).json({ success: false, message: "URL is not allowed." });
    }

    const cached = previewCache.get(normalizedUrl);
    if (cached && Date.now() < cached.expiresAt) {
      if (!cached.data) {
        return res.status(200).json({ success: true, preview: null });
      }
      return res.status(200).json({ success: true, preview: cached.data });
    }

    // Deduplicate concurrent fetches for the same URL
    let promise = inFlightMap.get(normalizedUrl);
    if (!promise) {
      promise = (async () => {
        const ytId = extractYouTubeVideoId(normalizedUrl);
        if (ytId) {
          return await fetchYouTubePreview(normalizedUrl, ytId);
        }
        const { finalUrl, html } = await fetchWithSafeRedirects(normalizedUrl);
        return parseHtmlPreview(html, finalUrl);
      })();
      inFlightMap.set(normalizedUrl, promise);
    }

    let preview = null;
    try {
      preview = await promise;
    } catch {
      preview = null;
    } finally {
      inFlightMap.delete(normalizedUrl);
    }

    if (preview) {
      setCache(normalizedUrl, preview, SUCCESS_TTL_MS);
    } else {
      setCache(normalizedUrl, null, FAIL_TTL_MS);
    }

    return res.status(200).json({ success: true, preview });
  } catch (error) {
    console.error("getLinkPreview error:", error?.message || error);
    return res.status(200).json({ success: true, preview: null });
  }
};
