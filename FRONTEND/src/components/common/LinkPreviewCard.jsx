import React, { useEffect, useState } from "react";
import { ExternalLink, Globe, Play } from "lucide-react";
import { fetchLinkPreview } from "@/lib/linkPreview";

const LinkPreviewCard = ({ url, variant = "pulse", isMine = false }) => {
  const [preview, setPreview] = useState(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [faviconFailed, setFaviconFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setImgFailed(false);
    setFaviconFailed(false);
    if (!url) {
      setPreview(null);
      return undefined;
    }

    fetchLinkPreview(url).then((data) => {
      if (active) setPreview(data);
    });

    return () => {
      active = false;
    };
  }, [url]);

  if (!preview || (!preview.title && !preview.description && !preview.image)) {
    return null;
  }

  const showImage = Boolean(preview.image && !imgFailed);
  const showFavicon = Boolean(preview.favicon && !faviconFailed);
  const isVideo = preview.kind === "video";

  if (variant === "chat") {
    return (
      <a
        href={preview.url || url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`mt-2 block w-full max-w-[290px] rounded-xl overflow-hidden border transition-all duration-150 hover:brightness-105 group ${
          isMine
            ? "bg-black/20 border-white/20 hover:border-white/35 text-white"
            : "bg-[var(--surface-2)]/85 border-[var(--border)]/80 hover:border-[var(--primary)]/45 text-[var(--foreground)]"
        }`}
      >
        {showImage && (
          <div className="relative w-full h-32 bg-black/25 overflow-hidden">
            <img
              src={preview.image}
              alt={preview.title || preview.domain}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            {isVideo && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                <span className="size-9 rounded-full bg-black/70 backdrop-blur-sm text-white flex items-center justify-center ring-1 ring-white/25">
                  <Play className="size-4 fill-white ml-0.5" />
                </span>
              </span>
            )}
          </div>
        )}
        <div className="px-2.5 py-2 space-y-0.5">
          <div
            className={`flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide ${
              isMine ? "text-white/75" : "text-[var(--muted-foreground)]"
            }`}
          >
            {showFavicon ? (
              <img
                src={preview.favicon}
                alt=""
                onError={() => setFaviconFailed(true)}
                className="size-3 rounded-sm shrink-0"
              />
            ) : (
              <Globe className="size-3 shrink-0" />
            )}
            <span className="truncate">{preview.siteName || preview.domain}</span>
          </div>
          <p className="text-[12px] font-semibold leading-snug line-clamp-2">
            {preview.title}
          </p>
          {preview.description && (
            <p
              className={`text-[11px] leading-snug line-clamp-1 ${
                isMine ? "text-white/70" : "text-[var(--muted-foreground)]"
              }`}
            >
              {preview.description}
            </p>
          )}
        </div>
      </a>
    );
  }

  // Pulse variant: richer card that matches NOVA's dark/light surface theme
  return (
    <a
      href={preview.url || url}
      target="_blank"
      rel="noopener noreferrer"
      className="group mt-2 flex flex-col sm:flex-row rounded-2xl overflow-hidden border border-[var(--border)]/70 bg-[var(--surface-2)]/55 hover:bg-[var(--surface-2)]/85 hover:border-[var(--primary)]/40 transition-all duration-200"
    >
      {showImage && (
        <div className="relative w-full sm:w-44 h-40 sm:h-auto sm:min-h-[108px] shrink-0 bg-black/25 overflow-hidden">
          <img
            src={preview.image}
            alt={preview.title || preview.domain}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
          {isVideo && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/20">
              <span className="size-10 rounded-full bg-black/70 backdrop-blur-sm text-white flex items-center justify-center ring-1 ring-white/25 group-hover:scale-105 transition-transform">
                <Play className="size-4.5 fill-white ml-0.5" />
              </span>
            </span>
          )}
        </div>
      )}

      <div className="flex-1 min-w-0 p-3 flex flex-col justify-center gap-1">
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            {showFavicon ? (
              <img
                src={preview.favicon}
                alt=""
                onError={() => setFaviconFailed(true)}
                className="size-3.5 rounded-sm shrink-0"
              />
            ) : (
              <Globe className="size-3.5 shrink-0" />
            )}
            <span className="truncate">{preview.siteName || preview.domain}</span>
          </span>
          <ExternalLink className="size-3 shrink-0 opacity-60 group-hover:opacity-100 group-hover:text-[var(--primary)] transition-all" />
        </div>

        <p className="text-[13.5px] font-bold text-[var(--foreground)] leading-snug line-clamp-2 group-hover:text-[var(--primary)] transition-colors">
          {preview.title}
        </p>

        {preview.description && (
          <p className="text-[12px] text-[var(--muted-foreground)] leading-relaxed line-clamp-2">
            {preview.description}
          </p>
        )}
      </div>
    </a>
  );
};

export default LinkPreviewCard;
