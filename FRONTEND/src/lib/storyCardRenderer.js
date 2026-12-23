import QRCode from "qrcode";

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function normalizeHex(color, fallback = "#6366f1") {
  if (!color || typeof color !== "string") return fallback;
  const trimmed = color.trim();
  if (HEX_RE.test(trimmed)) {
    if (trimmed.length === 4) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
    }
    return trimmed;
  }
  const rgbMatch = trimmed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]).toString(16).padStart(2, "0");
    const g = Number(rgbMatch[2]).toString(16).padStart(2, "0");
    const b = Number(rgbMatch[3]).toString(16).padStart(2, "0");
    return `#${r}${g}${b}`;
  }
  return fallback;
}

function hexToRgba(hex, alpha = 1) {
  const safe = normalizeHex(hex, "#6366f1");
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isColorDark(hex) {
  const safe = normalizeHex(hex, "#08061a");
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 140;
}

export function getStoryCardPresets() {
  let themeBg = "#08061a";
  let themeSurface = "#100d26";
  let themePrimary = "#8b5cf6";
  let themeText = "#f8fafc";
  let themeMuted = "#94a3b8";

  if (typeof window !== "undefined") {
    const styles = getComputedStyle(document.documentElement);
    themeBg = normalizeHex(styles.getPropertyValue("--background"), themeBg);
    themeSurface = normalizeHex(styles.getPropertyValue("--surface"), themeSurface);
    themePrimary = normalizeHex(styles.getPropertyValue("--primary"), themePrimary);
    themeText = normalizeHex(styles.getPropertyValue("--foreground"), themeText);
    themeMuted = normalizeHex(styles.getPropertyValue("--muted-foreground"), themeMuted);
  }

  const themeDark = isColorDark(themeBg);

  return [
    {
      id: "theme",
      name: "My Theme",
      bgStart: themeBg,
      bgEnd: themeSurface,
      orbA: themePrimary,
      orbB: themeDark ? "#38bdf8" : "#a78bfa",
      cardBg: themeDark ? hexToRgba(themeSurface, 0.88) : "rgba(255,255,255,0.92)",
      cardBorder: themeDark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.10)",
      text: themeText,
      muted: themeMuted,
      accent: themePrimary,
      swatch: [themeBg, themePrimary],
      isDark: themeDark,
    },
    {
      id: "aurora",
      name: "Aurora",
      bgStart: "#07051a",
      bgEnd: "#111033",
      orbA: "#8b5cf6",
      orbB: "#06b6d4",
      cardBg: "rgba(16, 15, 38, 0.86)",
      cardBorder: "rgba(167, 139, 250, 0.28)",
      text: "#f8fafc",
      muted: "#a5b4fc",
      accent: "#a78bfa",
      swatch: ["#8b5cf6", "#06b6d4"],
      isDark: true,
    },
    {
      id: "sunset",
      name: "Sunset",
      bgStart: "#180814",
      bgEnd: "#2b0f1e",
      orbA: "#f43f5e",
      orbB: "#f59e0b",
      cardBg: "rgba(32, 13, 24, 0.86)",
      cardBorder: "rgba(251, 113, 133, 0.28)",
      text: "#fff7ed",
      muted: "#fda4af",
      accent: "#fb7185",
      swatch: ["#f43f5e", "#f59e0b"],
      isDark: true,
    },
    {
      id: "ocean",
      name: "Ocean",
      bgStart: "#040b18",
      bgEnd: "#081c30",
      orbA: "#0284c7",
      orbB: "#2dd4bf",
      cardBg: "rgba(8, 22, 38, 0.86)",
      cardBorder: "rgba(56, 189, 248, 0.28)",
      text: "#f0f9ff",
      muted: "#7dd3fc",
      accent: "#38bdf8",
      swatch: ["#0284c7", "#2dd4bf"],
      isDark: true,
    },
    {
      id: "oled",
      name: "OLED",
      bgStart: "#000000",
      bgEnd: "#0b0b0f",
      orbA: "#52525b",
      orbB: "#27272a",
      cardBg: "rgba(14, 14, 18, 0.94)",
      cardBorder: "rgba(255, 255, 255, 0.16)",
      text: "#fafafa",
      muted: "#a1a1aa",
      accent: "#e4e4e7",
      swatch: ["#000000", "#71717a"],
      isDark: true,
    },
    {
      id: "light",
      name: "Daylight",
      bgStart: "#f5f3ff",
      bgEnd: "#e0f2fe",
      orbA: "#818cf8",
      orbB: "#38bdf8",
      cardBg: "rgba(255, 255, 255, 0.94)",
      cardBorder: "rgba(15, 23, 42, 0.09)",
      text: "#0f172a",
      muted: "#64748b",
      accent: "#4f46e5",
      swatch: ["#f5f3ff", "#4f46e5"],
      isDark: false,
    },
  ];
}

export function getPostMediaItems(post) {
  if (!post) return [];
  if (Array.isArray(post.media) && post.media.length > 0) {
    return post.media.filter((m) => m?.url);
  }
  if (post.image) {
    const isVideo =
      post.mediaType === "video" ||
      post.image.includes("/video/") ||
      /\.(mp4|webm|mov)(\?|$)/i.test(post.image);
    return [{ url: post.image, mediaType: isVideo ? "video" : "image" }];
  }
  return [];
}

function getPosterUrlIfVideo(item) {
  if (!item?.url) return null;
  const isVideo =
    item.mediaType === "video" ||
    item.url.includes("/video/") ||
    /\.(mp4|webm|mov)(\?|$)/i.test(item.url);

  if (!isVideo) return { url: item.url, isVideo: false };

  // Cloudinary video -> crisp first-frame JPEG poster
  if (item.url.includes("res.cloudinary.com") && item.url.includes("/video/upload/")) {
    const posterUrl = item.url
      .replace("/video/upload/", "/video/upload/so_0,f_jpg,q_auto/")
      .replace(/\.(mp4|webm|mov)(\?.*)?$/i, ".jpg$2");
    return { url: posterUrl, isVideo: true };
  }

  return { url: null, isVideo: true };
}

function loadImageSafe(src) {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 9000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function formatCompactCount(n) {
  const num = Number(n) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

function formatPostDate(dateVal) {
  if (!dateVal) return "";
  try {
    return new Date(dateVal).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 4) {
  const paragraphs = String(text || "").replace(/\r/g, "").split("\n");
  const lines = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (lines.length < maxLines && lines.length > 0) lines.push("");
      continue;
    }

    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length >= maxLines) break;
    lines.push(current);
  }

  // Handle single ultra-long word/hashtag truncation + ellipsis on last line
  const truncated = lines.length > maxLines;
  const trimmed = lines.slice(0, maxLines);
  const fullJoined = String(text || "").trim().replace(/\s+/g, " ");
  const shownJoined = trimmed.join(" ").trim();
  const isCut = truncated || (trimmed.length === maxLines && fullJoined.length > shownJoined.length + 2);

  if (isCut && trimmed.length > 0) {
    let last = trimmed[trimmed.length - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    trimmed[trimmed.length - 1] = `${last.replace(/[,;.\s]+$/, "")}…`;
  }

  return trimmed;
}

function drawStyledCaptionLine(ctx, line, x, y, defaultColor, accentColor) {
  const tokens = line.split(/(\s+)/);
  let cursorX = x;
  for (const token of tokens) {
    const isHighlight = /^(#|@)[A-Za-z0-9_.-]+$/.test(token.replace(/[.,!?;:…]+$/, ""));
    ctx.fillStyle = isHighlight ? accentColor : defaultColor;
    ctx.fillText(token, cursorX, y);
    cursorX += ctx.measureText(token).width;
  }
}

function drawHeartIcon(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 24, size / 24);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-12, -2, -12, -11, -5, -11);
  ctx.bezierCurveTo(-1.5, -11, 0, -8.2, 0, -6.5);
  ctx.bezierCurveTo(0, -8.2, 1.5, -11, 5, -11);
  ctx.bezierCurveTo(12, -11, 12, -2, 0, 7);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawCommentIcon(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-9, -2);
  ctx.arc(0, -2, 9, Math.PI, Math.PI * 0.72, false);
  ctx.lineTo(-9, 9);
  ctx.lineTo(-3, 6.2);
  ctx.arc(0, -2, 9, Math.PI * 0.62, Math.PI, true);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawRepostIcon(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-8, -3);
  ctx.lineTo(-8, -6);
  ctx.arcTo(-8, -8, -6, -8, 2);
  ctx.lineTo(7, -8);
  ctx.moveTo(4, -11);
  ctx.lineTo(7, -8);
  ctx.lineTo(4, -5);
  ctx.moveTo(8, 3);
  ctx.lineTo(8, 6);
  ctx.arcTo(8, 8, 6, 8, 2);
  ctx.lineTo(-7, 8);
  ctx.moveTo(-4, 11);
  ctx.lineTo(-7, 8);
  ctx.lineTo(-4, 5);
  ctx.stroke();
  ctx.restore();
}

const FONT_STACK = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export async function renderStoryCardToCanvas(canvas, options) {
  const {
    post,
    preset,
    aspect = "story", // "story" (1080x1920) | "portrait" (1080x1350)
    showCaption = true,
    showStats = true,
    showQr = true,
    mediaIndex = 0,
    postUrl = "",
  } = options;

  const isStory = aspect === "story";
  const W = 1080;
  const H = isStory ? 1920 : 1350;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const mediaItems = getPostMediaItems(post);
  const selectedItem = mediaItems[mediaIndex] || mediaItems[0] || null;
  const posterInfo = getPosterUrlIfVideo(selectedItem);

  const author = post?.author || {};
  const authorName = author.fullName || author.username || "Nova User";
  const authorHandle = author.username ? `@${author.username}` : "";
  const collaborators = (post?.collaborators || []).filter(
    (c) => c && (c._id || c).toString() !== (author._id || "").toString()
  );

  // Load images & QR in parallel
  const [mediaImg, avatarImg, qrDataUrl] = await Promise.all([
    posterInfo?.url ? loadImageSafe(posterInfo.url) : Promise.resolve(null),
    author.profilePicture ? loadImageSafe(author.profilePicture) : Promise.resolve(null),
    showQr && postUrl
      ? QRCode.toDataURL(postUrl, {
          width: 240,
          margin: 1,
          color: { dark: "#09090b", light: "#ffffff" },
          errorCorrectionLevel: "M",
        }).catch(() => null)
      : Promise.resolve(null),
  ]);
  const qrImg = qrDataUrl ? await loadImageSafe(qrDataUrl) : null;

  /* ── 1. BACKGROUND GRADIENT + GLOW ORBS ── */
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, preset.bgStart);
  bgGrad.addColorStop(1, preset.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Soft blurred ambient orbs
  const orb1 = ctx.createRadialGradient(W * 0.18, H * 0.16, 40, W * 0.18, H * 0.16, W * 0.72);
  orb1.addColorStop(0, hexToRgba(preset.orbA, preset.isDark ? 0.36 : 0.22));
  orb1.addColorStop(1, hexToRgba(preset.orbA, 0));
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, W, H);

  const orb2 = ctx.createRadialGradient(W * 0.86, H * 0.82, 40, W * 0.86, H * 0.82, W * 0.68);
  orb2.addColorStop(0, hexToRgba(preset.orbB, preset.isDark ? 0.28 : 0.18));
  orb2.addColorStop(1, hexToRgba(preset.orbB, 0));
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, W, H);

  // Ultra-subtle dot grid pattern for texture
  ctx.fillStyle = preset.isDark ? "rgba(255,255,255,0.032)" : "rgba(15,23,42,0.035)";
  const gridStep = 48;
  for (let gx = 24; gx < W; gx += gridStep) {
    for (let gy = 24; gy < H; gy += gridStep) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ── 2. TOP BRAND HEADER ── */
  const topY = isStory ? 112 : 66;
  const padX = 76;

  // Brand icon badge
  ctx.save();
  roundRectPath(ctx, padX, topY, 56, 56, 18);
  const logoGrad = ctx.createLinearGradient(padX, topY, padX + 56, topY + 56);
  logoGrad.addColorStop(0, preset.orbA);
  logoGrad.addColorStop(1, preset.orbB);
  ctx.fillStyle = logoGrad;
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(padX + 28, topY + 28, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(padX + 28, topY + 28, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = preset.text;
  ctx.font = `800 36px ${FONT_STACK}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("NOVA", padX + 74, topY + 29);

  // Date pill on right
  const dateText = formatPostDate(post?.createdAt);
  if (dateText) {
    ctx.font = `600 23px ${FONT_STACK}`;
    const dWidth = ctx.measureText(dateText).width + 44;
    const dx = W - padX - dWidth;
    roundRectPath(ctx, dx, topY + 6, dWidth, 44, 22);
    ctx.fillStyle = preset.isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)";
    ctx.fill();
    ctx.strokeStyle = preset.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = preset.muted;
    ctx.textAlign = "center";
    ctx.fillText(dateText, dx + dWidth / 2, topY + 29);
  }

  /* ── 3. MEASURE & BUILD MAIN FLOATING CARD ── */
  const cardX = 68;
  const cardW = W - cardX * 2;
  const innerPad = 40;
  const contentW = cardW - innerPad * 2;

  const captionText = showCaption ? (post?.caption || "").trim() : "";
  ctx.font = `500 30px ${FONT_STACK}`;
  const maxCaptionLines = isStory ? 4 : 3;
  const captionLines = captionText ? wrapTextLines(ctx, captionText, contentW, maxCaptionLines) : [];
  const captionLineH = 44;

  const headerH = 92;
  const hasQuote = Boolean(post?.repostOf && typeof post.repostOf === "object");
  const quoteH = hasQuote ? 74 : 0;
  const statsH = showStats ? 70 : 0;
  const captionBlockH = captionLines.length > 0 ? 28 + captionLines.length * captionLineH : 0;

  // Media box height adapts nicely to image aspect ratio + canvas height
  const maxFooterReserve = showQr ? (isStory ? 230 : 175) : isStory ? 130 : 100;
  const cardTopMin = isStory ? 226 : 158;
  const availableCardH = H - cardTopMin - maxFooterReserve;

  let mediaH = 0;
  if (mediaImg) {
    const natRatio = mediaImg.width / mediaImg.height;
    const targetH = contentW / natRatio;
    const maxMediaH = availableCardH - innerPad * 2 - headerH - 28 - quoteH - captionBlockH - statsH;
    const minMediaH = isStory ? 460 : 340;
    mediaH = Math.max(minMediaH, Math.min(maxMediaH, targetH, isStory ? 960 : 660));
  } else if (posterInfo?.isVideo) {
    mediaH = isStory ? 460 : 320;
  }

  const cardH =
    innerPad +
    headerH +
    (mediaH > 0 ? 26 + mediaH : 0) +
    (hasQuote ? 22 + quoteH : 0) +
    captionBlockH +
    (showStats ? 24 + statsH : 0) +
    innerPad;

  // Center card vertically between header and footer
  const spaceTop = isStory ? 210 : 148;
  const spaceBottom = H - maxFooterReserve;
  const cardY = Math.max(spaceTop, Math.round(spaceTop + (spaceBottom - spaceTop - cardH) / 2));

  // Card drop shadow + surface fill
  ctx.save();
  ctx.shadowColor = preset.isDark ? "rgba(0,0,0,0.55)" : "rgba(15,23,42,0.16)";
  ctx.shadowBlur = 64;
  ctx.shadowOffsetY = 28;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fillStyle = preset.cardBg;
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.strokeStyle = preset.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  let cursorY = cardY + innerPad;

  /* ── 4. AUTHOR ROW ── */
  const avatarR = 40;
  const avatarCx = cardX + innerPad + avatarR;
  const avatarCy = cursorY + avatarR;

  // Accent ring around avatar
  ctx.save();
  const ringGrad = ctx.createLinearGradient(
    avatarCx - avatarR,
    avatarCy - avatarR,
    avatarCx + avatarR,
    avatarCy + avatarR
  );
  ringGrad.addColorStop(0, preset.orbA);
  ringGrad.addColorStop(1, preset.orbB);
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 4, 0, Math.PI * 2);
  ctx.fillStyle = ringGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
  ctx.clip();
  if (avatarImg) {
    drawCoverImage(ctx, avatarImg, avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
  } else {
    ctx.fillStyle = preset.isDark ? "#27272a" : "#e2e8f0";
    ctx.fillRect(avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = preset.text;
    ctx.font = `700 32px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(authorName.charAt(0).toUpperCase(), avatarCx, avatarCy + 2);
  }
  ctx.restore();

  const textStartX = avatarCx + avatarR + 24;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = preset.text;
  ctx.font = `700 32px ${FONT_STACK}`;
  const displayTitle =
    collaborators.length > 0
      ? `${authorName} +${collaborators.length}`
      : authorName;
  ctx.fillText(displayTitle, textStartX, avatarCy - 14);

  ctx.fillStyle = preset.muted;
  ctx.font = `500 24px ${FONT_STACK}`;
  ctx.fillText(
    collaborators.length > 0 ? `${authorHandle} · Collab Post` : authorHandle || "on Nova",
    textStartX,
    avatarCy + 20
  );

  // Subtle multi-slide badge on top-right
  if (mediaItems.length > 1) {
    const badgeLabel = `${mediaIndex + 1} / ${mediaItems.length}`;
    ctx.font = `600 21px ${FONT_STACK}`;
    const bw = ctx.measureText(badgeLabel).width + 32;
    const bx = cardX + cardW - innerPad - bw;
    roundRectPath(ctx, bx, avatarCy - 19, bw, 38, 19);
    ctx.fillStyle = preset.isDark ? "rgba(255,255,255,0.10)" : "rgba(15,23,42,0.06)";
    ctx.fill();
    ctx.fillStyle = preset.muted;
    ctx.textAlign = "center";
    ctx.fillText(badgeLabel, bx + bw / 2, avatarCy + 1);
  }

  cursorY += headerH;

  /* ── 5. MEDIA FRAME ── */
  if (mediaH > 0) {
    cursorY += 26;
    const mx = cardX + innerPad;
    const my = cursorY;

    ctx.save();
    roundRectPath(ctx, mx, my, contentW, mediaH, 32);
    ctx.clip();

    if (mediaImg) {
      drawCoverImage(ctx, mediaImg, mx, my, contentW, mediaH);
    } else {
      const phGrad = ctx.createLinearGradient(mx, my, mx + contentW, my + mediaH);
      phGrad.addColorStop(0, hexToRgba(preset.orbA, 0.35));
      phGrad.addColorStop(1, hexToRgba(preset.orbB, 0.35));
      ctx.fillStyle = phGrad;
      ctx.fillRect(mx, my, contentW, mediaH);
    }

    // Play pill overlay for video posts
    if (posterInfo?.isVideo) {
      const pillCx = mx + contentW / 2;
      const pillCy = my + mediaH / 2;
      ctx.beginPath();
      ctx.arc(pillCx, pillCy, 52, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.52)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pillCx - 14, pillCy - 20);
      ctx.lineTo(pillCx + 22, pillCy);
      ctx.lineTo(pillCx - 14, pillCy + 20);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    ctx.restore();

    roundRectPath(ctx, mx, my, contentW, mediaH, 32);
    ctx.strokeStyle = preset.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    cursorY += mediaH;
  }

  /* ── 6. QUOTED POST STRIP (IF REPOST/QUOTE) ── */
  if (hasQuote) {
    cursorY += 22;
    const qx = cardX + innerPad;
    roundRectPath(ctx, qx, cursorY, contentW, quoteH, 20);
    ctx.fillStyle = preset.isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.045)";
    ctx.fill();
    ctx.strokeStyle = preset.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const qAuthor = post.repostOf?.author?.username
      ? `@${post.repostOf.author.username}`
      : post.repostOf?.author?.fullName || "Original post";
    const qText = (post.repostOf?.caption || "").replace(/\s+/g, " ").trim();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = preset.accent;
    ctx.font = `700 22px ${FONT_STACK}`;
    ctx.fillText(`Quoting ${qAuthor}`, qx + 24, cursorY + 26);

    ctx.fillStyle = preset.muted;
    ctx.font = `500 21px ${FONT_STACK}`;
    const qLine = qText ? wrapTextLines(ctx, qText, contentW - 48, 1)[0] : "View original post on Nova";
    ctx.fillText(qLine, qx + 24, cursorY + 52);

    cursorY += quoteH;
  }

  /* ── 7. CAPTION ── */
  if (captionLines.length > 0) {
    cursorY += 28;
    ctx.font = `500 30px ${FONT_STACK}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    for (const line of captionLines) {
      drawStyledCaptionLine(ctx, line, cardX + innerPad, cursorY, preset.text, preset.accent);
      cursorY += captionLineH;
    }
  }

  /* ── 8. STATS BAR ── */
  if (showStats) {
    cursorY += 24;
    // Hairline divider
    ctx.strokeStyle = preset.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX + innerPad, cursorY);
    ctx.lineTo(cardX + cardW - innerPad, cursorY);
    ctx.stroke();

    const rowCy = cursorY + 42;
    const likesCount = formatCompactCount(post?.likes?.length || 0);
    const commentsCount = formatCompactCount(post?.comments?.length || 0);
    const repostsCount = formatCompactCount(post?.reposts?.length || 0);

    let sx = cardX + innerPad + 14;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `600 25px ${FONT_STACK}`;

    // Likes
    drawHeartIcon(ctx, sx, rowCy + 2, 28, "#f43f5e");
    sx += 28;
    ctx.fillStyle = preset.text;
    ctx.fillText(likesCount, sx, rowCy);
    sx += ctx.measureText(likesCount).width + 44;

    // Comments
    drawCommentIcon(ctx, sx, rowCy + 1, 27, preset.muted);
    sx += 28;
    ctx.fillStyle = preset.text;
    ctx.fillText(commentsCount, sx, rowCy);
    sx += ctx.measureText(commentsCount).width + 44;

    // Reposts
    if (Number(post?.reposts?.length || 0) > 0) {
      drawRepostIcon(ctx, sx, rowCy, 28, preset.accent);
      sx += 28;
      ctx.fillStyle = preset.text;
      ctx.fillText(repostsCount, sx, rowCy);
    }

    // Subtle CTA on right
    ctx.textAlign = "right";
    ctx.fillStyle = preset.muted;
    ctx.font = `600 22px ${FONT_STACK}`;
    ctx.fillText("Tap to explore", cardX + cardW - innerPad, rowCy);
  }

  /* ── 9. FOOTER WITH OPTIONAL QR CODE ── */
  const footerCenterY = H - (showQr ? (isStory ? 120 : 88) : isStory ? 72 : 52);

  if (showQr && qrImg) {
    const qrSize = isStory ? 128 : 104;
    const footerCardW = Math.min(cardW, 560);
    const fx = (W - footerCardW) / 2;
    const fy = footerCenterY - qrSize / 2 - 14;
    const fh = qrSize + 28;

    roundRectPath(ctx, fx, fy, footerCardW, fh, 32);
    ctx.fillStyle = preset.isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.88)";
    ctx.fill();
    ctx.strokeStyle = preset.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Rounded white QR tile
    ctx.save();
    roundRectPath(ctx, fx + 18, fy + 14, qrSize, qrSize, 18);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.clip();
    ctx.drawImage(qrImg, fx + 18, fy + 14, qrSize, qrSize);
    ctx.restore();

    const ftx = fx + 18 + qrSize + 28;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = preset.text;
    ctx.font = `700 27px ${FONT_STACK}`;
    ctx.fillText("Scan to view on NOVA", ftx, footerCenterY - 14);

    ctx.fillStyle = preset.muted;
    ctx.font = `500 22px ${FONT_STACK}`;
    ctx.fillText(authorHandle || "Open post", ftx, footerCenterY + 20);
  } else {
    const shortHost =
      typeof window !== "undefined" ? window.location.host : "nova.app";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = preset.muted;
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.fillText(`Shared via NOVA  ·  ${shortHost}`, W / 2, footerCenterY);
  }
}

export async function renderProfileCardToCanvas(canvas, options) {
  const {
    profile,
    preset,
    aspect = "story", // "story" (1080x1920) | "portrait" (1080x1350)
    showCaption = true, // toggles bio
    showStats = true,
    showQr = true,
    postUrl = "",
  } = options;

  const isStory = aspect === "story";
  const W = 1080;
  const H = isStory ? 1920 : 1350;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx || !profile) return;

  const fullName = profile.fullName || profile.username || "Nova User";
  const handle = profile.username ? `@${profile.username}` : "";
  const country = profile.country || "";
  const website = (profile.website || "").replace(/^https?:\/\//i, "").replace(/\/$/, "");
  const bioText = showCaption ? (profile.bio || "").trim() : "";

  const postsCount = formatCompactCount(
    Array.isArray(profile.posts) ? profile.posts.length : profile.postsCount || 0
  );
  const followersCount = formatCompactCount(
    Array.isArray(profile.followers) ? profile.followers.length : profile.followersCount || 0
  );
  const followingCount = formatCompactCount(
    Array.isArray(profile.following) ? profile.following.length : profile.followingCount || 0
  );

  // Load cover, avatar & QR in parallel
  const [coverImg, avatarImg, qrDataUrl] = await Promise.all([
    profile.coverPicture ? loadImageSafe(profile.coverPicture) : Promise.resolve(null),
    profile.profilePicture ? loadImageSafe(profile.profilePicture) : Promise.resolve(null),
    showQr && postUrl
      ? QRCode.toDataURL(postUrl, {
          width: 240,
          margin: 1,
          color: { dark: "#09090b", light: "#ffffff" },
          errorCorrectionLevel: "M",
        }).catch(() => null)
      : Promise.resolve(null),
  ]);
  const qrImg = qrDataUrl ? await loadImageSafe(qrDataUrl) : null;

  /* ── 1. BACKGROUND GRADIENT + GLOW ORBS + DOT GRID ── */
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, preset.bgStart);
  bgGrad.addColorStop(1, preset.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const orb1 = ctx.createRadialGradient(W * 0.16, H * 0.18, 40, W * 0.16, H * 0.18, W * 0.72);
  orb1.addColorStop(0, hexToRgba(preset.orbA, preset.isDark ? 0.40 : 0.24));
  orb1.addColorStop(1, hexToRgba(preset.orbA, 0));
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, W, H);

  const orb2 = ctx.createRadialGradient(W * 0.86, H * 0.78, 40, W * 0.86, H * 0.78, W * 0.68);
  orb2.addColorStop(0, hexToRgba(preset.orbB, preset.isDark ? 0.30 : 0.20));
  orb2.addColorStop(1, hexToRgba(preset.orbB, 0));
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = preset.isDark ? "rgba(255,255,255,0.032)" : "rgba(15,23,42,0.035)";
  const gridStep = 48;
  for (let gx = 24; gx < W; gx += gridStep) {
    for (let gy = 24; gy < H; gy += gridStep) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ── 2. TOP BRAND HEADER ── */
  const topY = isStory ? 112 : 64;
  const padX = 76;

  ctx.save();
  roundRectPath(ctx, padX, topY, 56, 56, 18);
  const logoGrad = ctx.createLinearGradient(padX, topY, padX + 56, topY + 56);
  logoGrad.addColorStop(0, preset.orbA);
  logoGrad.addColorStop(1, preset.orbB);
  ctx.fillStyle = logoGrad;
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(padX + 28, topY + 28, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(padX + 28, topY + 28, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = preset.text;
  ctx.font = `800 36px ${FONT_STACK}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("NOVA", padX + 74, topY + 29);

  // "PROFILE" badge on right
  const badgeText = "PROFILE CARD";
  ctx.font = `700 20px ${FONT_STACK}`;
  const bWidth = ctx.measureText(badgeText).width + 44;
  const bx = W - padX - bWidth;
  roundRectPath(ctx, bx, topY + 6, bWidth, 44, 22);
  ctx.fillStyle = preset.isDark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)";
  ctx.fill();
  ctx.strokeStyle = preset.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = preset.muted;
  ctx.textAlign = "center";
  ctx.fillText(badgeText, bx + bWidth / 2, topY + 29);

  /* ── 3. MEASURE & DRAW FLOATING PROFILE CARD ── */
  const cardX = 68;
  const cardW = W - cardX * 2;
  const innerPad = 48;
  const contentW = cardW - innerPad * 2;

  const bannerH = isStory ? 380 : 280;
  const avatarR = isStory ? 112 : 94;
  const avatarOverlap = Math.round(avatarR * 0.56);

  ctx.font = `500 30px ${FONT_STACK}`;
  const bioLines = bioText ? wrapTextLines(ctx, bioText, contentW - 24, isStory ? 4 : 3) : [];
  const bioLineH = 44;

  const metaLineH = country ? 40 : 0;
  const bioBlockH = bioLines.length > 0 ? 28 + bioLines.length * bioLineH : 0;
  const websiteBlockH = website ? 68 : 0;
  const statsBlockH = showStats ? (isStory ? 168 : 148) : 0;
  const bottomPad = isStory ? 56 : 44;

  const cardH =
    bannerH +
    (avatarR - avatarOverlap) +
    36 + // gap below avatar
    56 + // full name
    40 + // handle
    metaLineH +
    bioBlockH +
    statsBlockH +
    websiteBlockH +
    bottomPad;

  const maxFooterReserve = showQr ? (isStory ? 245 : 185) : isStory ? 130 : 100;
  const spaceTop = isStory ? 220 : 148;
  const spaceBottom = H - maxFooterReserve;
  const cardY = Math.max(spaceTop, Math.round(spaceTop + (spaceBottom - spaceTop - cardH) / 2));

  // Shadow + card fill
  ctx.save();
  ctx.shadowColor = preset.isDark ? "rgba(0,0,0,0.55)" : "rgba(15,23,42,0.16)";
  ctx.shadowBlur = 64;
  ctx.shadowOffsetY = 28;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 52);
  ctx.fillStyle = preset.cardBg;
  ctx.fill();
  ctx.restore();

  // Clip cover banner to top rounded corners of card
  ctx.save();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 52);
  ctx.clip();

  if (coverImg) {
    drawCoverImage(ctx, coverImg, cardX, cardY, cardW, bannerH);
    // Subtle dark gradient scrim along bottom edge for smooth blend
    const scrim = ctx.createLinearGradient(0, cardY + bannerH * 0.45, 0, cardY + bannerH);
    scrim.addColorStop(0, "rgba(0,0,0,0)");
    scrim.addColorStop(1, preset.isDark ? "rgba(0,0,0,0.58)" : "rgba(15,23,42,0.28)");
    ctx.fillStyle = scrim;
    ctx.fillRect(cardX, cardY, cardW, bannerH);
  } else {
    const covGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + bannerH);
    covGrad.addColorStop(0, hexToRgba(preset.orbA, 0.72));
    covGrad.addColorStop(0.55, hexToRgba(preset.orbB, 0.56));
    covGrad.addColorStop(1, preset.bgEnd);
    ctx.fillStyle = covGrad;
    ctx.fillRect(cardX, cardY, cardW, bannerH);
  }
  ctx.restore();

  // Card border hairline
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 52);
  ctx.strokeStyle = preset.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  /* ── 4. CENTERED AVATAR WITH RING ── */
  const avatarCx = W / 2;
  const avatarCy = cardY + bannerH - avatarOverlap + 20;

  ctx.save();
  // Outer card-matching cutout border
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 12, 0, Math.PI * 2);
  ctx.fillStyle = preset.isDark ? preset.bgStart : "#ffffff";
  ctx.fill();

  // Gradient ring
  const ringGrad = ctx.createLinearGradient(
    avatarCx - avatarR,
    avatarCy - avatarR,
    avatarCx + avatarR,
    avatarCy + avatarR
  );
  ringGrad.addColorStop(0, preset.orbA);
  ringGrad.addColorStop(1, preset.orbB);
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 6, 0, Math.PI * 2);
  ctx.fillStyle = ringGrad;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
  ctx.clip();
  if (avatarImg) {
    drawCoverImage(ctx, avatarImg, avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
  } else {
    ctx.fillStyle = preset.isDark ? "#27272a" : "#e2e8f0";
    ctx.fillRect(avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = preset.text;
    ctx.font = `800 84px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fullName.charAt(0).toUpperCase(), avatarCx, avatarCy + 4);
  }
  ctx.restore();

  /* ── 5. IDENTITY: NAME, HANDLE, COUNTRY ── */
  let cursorY = avatarCy + avatarR + 48;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = preset.text;
  ctx.font = `800 46px ${FONT_STACK}`;
  let safeName = fullName;
  while (safeName.length > 3 && ctx.measureText(safeName).width > contentW) {
    safeName = `${safeName.slice(0, -2)}…`;
  }
  ctx.fillText(safeName, W / 2, cursorY);
  cursorY += 48;

  ctx.fillStyle = preset.accent;
  ctx.font = `600 28px ${FONT_STACK}`;
  ctx.fillText(handle || "Nova Member", W / 2, cursorY);
  cursorY += 40;

  if (country) {
    ctx.fillStyle = preset.muted;
    ctx.font = `500 24px ${FONT_STACK}`;
    ctx.fillText(`📍 ${country}`, W / 2, cursorY + 4);
    cursorY += metaLineH;
  }

  /* ── 6. BIO ── */
  if (bioLines.length > 0) {
    cursorY += 20;
    ctx.font = `500 30px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const line of bioLines) {
      // Draw centered with accent-colored #hashtags / @mentions
      const lineW = ctx.measureText(line).width;
      drawStyledCaptionLine(
        ctx,
        line,
        W / 2 - lineW / 2,
        cursorY,
        preset.isDark ? "rgba(248,250,252,0.88)" : "rgba(15,23,42,0.82)",
        preset.accent
      );
      cursorY += bioLineH;
    }
    cursorY += 10;
  }

  /* ── 7. STATS PILLS (POSTS / FOLLOWERS / FOLLOWING) ── */
  if (showStats) {
    cursorY += 28;
    const gap = 20;
    const statW = (contentW - gap * 2) / 3;
    const statH = isStory ? 124 : 108;
    const statsData = [
      { label: "POSTS", value: postsCount },
      { label: "FOLLOWERS", value: followersCount },
      { label: "FOLLOWING", value: followingCount },
    ];

    statsData.forEach((item, idx) => {
      const sx = cardX + innerPad + idx * (statW + gap);
      roundRectPath(ctx, sx, cursorY, statW, statH, 28);
      ctx.fillStyle = preset.isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.045)";
      ctx.fill();
      ctx.strokeStyle = preset.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = preset.text;
      ctx.font = `800 38px ${FONT_STACK}`;
      ctx.fillText(item.value, sx + statW / 2, cursorY + statH * 0.42);

      ctx.fillStyle = preset.muted;
      ctx.font = `700 18px ${FONT_STACK}`;
      ctx.fillText(item.label, sx + statW / 2, cursorY + statH * 0.72);
    });

    cursorY += statH;
  }

  /* ── 8. WEBSITE PILL ── */
  if (website) {
    cursorY += 28;
    ctx.font = `600 23px ${FONT_STACK}`;
    const lowerSite = website.toLowerCase();
    const displaySite = lowerSite.includes("portfolio")
      ? "Portfolio"
      : lowerSite.includes("linktr.ee")
        ? "Linktree"
        : lowerSite.includes("behance.")
          ? "Behance"
          : lowerSite.includes("dribbble.")
            ? "Dribbble"
            : lowerSite.includes("medium.")
              ? "Medium"
              : "Website";
    const label = `🔗  ${displaySite}`;
    const pillW = Math.min(contentW, ctx.measureText(label).width + 54);
    const pillH = 48;
    const px = W / 2 - pillW / 2;

    roundRectPath(ctx, px, cursorY, pillW, pillH, 24);
    ctx.fillStyle = hexToRgba(preset.accent, preset.isDark ? 0.16 : 0.10);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(preset.accent, 0.35);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = preset.accent;
    ctx.fillText(label, W / 2, cursorY + pillH / 2 + 1);
  }

  /* ── 9. FOOTER WITH OPTIONAL QR CODE ── */
  const footerCenterY = H - (showQr ? (isStory ? 126 : 92) : isStory ? 72 : 52);

  if (showQr && qrImg) {
    const qrSize = isStory ? 130 : 104;
    const footerCardW = Math.min(cardW, 560);
    const fx = (W - footerCardW) / 2;
    const fy = footerCenterY - qrSize / 2 - 14;
    const fh = qrSize + 28;

    roundRectPath(ctx, fx, fy, footerCardW, fh, 32);
    ctx.fillStyle = preset.isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.88)";
    ctx.fill();
    ctx.strokeStyle = preset.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.save();
    roundRectPath(ctx, fx + 18, fy + 14, qrSize, qrSize, 18);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.clip();
    ctx.drawImage(qrImg, fx + 18, fy + 14, qrSize, qrSize);
    ctx.restore();

    const ftx = fx + 18 + qrSize + 28;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = preset.text;
    ctx.font = `700 27px ${FONT_STACK}`;
    ctx.fillText("Scan to follow on NOVA", ftx, footerCenterY - 14);

    ctx.fillStyle = preset.muted;
    ctx.font = `500 22px ${FONT_STACK}`;
    ctx.fillText(handle || "Open profile", ftx, footerCenterY + 20);
  } else {
    const shortHost =
      typeof window !== "undefined" ? window.location.host : "nova.app";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = preset.muted;
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.fillText(`Find me on NOVA  ·  ${shortHost}`, W / 2, footerCenterY);
  }
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not export story card image."));
    }, "image/png");
  });
}
