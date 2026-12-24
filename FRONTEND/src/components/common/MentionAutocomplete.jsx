import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Hash, Loader2 } from "lucide-react";
import { useSelector } from "react-redux";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { apiUrl } from "@/lib/api";
import { getDisplayName } from "@/lib/utils";

const TAG_CACHE_TTL_MS = 5 * 60 * 1000;
const EMPTY_ARRAY = [];
let cachedTrendingTags = null;
let cachedTagsFetchedAt = 0;
let inflightTagsPromise = null;

async function fetchTrendingTagsCached() {
  const now = Date.now();
  if (cachedTrendingTags && now - cachedTagsFetchedAt < TAG_CACHE_TTL_MS) {
    return cachedTrendingTags;
  }
  if (inflightTagsPromise) return inflightTagsPromise;

  inflightTagsPromise = axios
    .get(apiUrl("/api/v1/post/explore"), { withCredentials: true })
    .then((res) => {
      const raw = res.data?.trendingTags || [];
      const normalized = raw
        .map((item) =>
          typeof item === "string"
            ? { tag: item.replace(/^#/, ""), count: 0 }
            : { tag: String(item?.tag || "").replace(/^#/, ""), count: Number(item?.count || 0) }
        )
        .filter((item) => item.tag.length > 0);
      cachedTrendingTags = normalized;
      cachedTagsFetchedAt = Date.now();
      return normalized;
    })
    .catch(() => cachedTrendingTags || [])
    .finally(() => {
      inflightTagsPromise = null;
    });

  return inflightTagsPromise;
}

/**
 * Detects an active `@mention` or `#hashtag` token ending at `cursorPos`.
 */
export function findActiveTrigger(value, cursorPos, allowHashtags = true) {
  if (typeof value !== "string" || typeof cursorPos !== "number" || cursorPos < 0) {
    return null;
  }

  const beforeCursor = value.slice(0, cursorPos);
  // Look backwards for start of token (whitespace or opening bracket)
  const match = beforeCursor.match(/(?:^|[\s([{"'])([@#])([A-Za-z0-9_.-]*)$/);
  if (!match) return null;

  const symbol = match[1];
  const query = match[2] || "";
  if (symbol === "#" && !allowHashtags) return null;

  const start = cursorPos - query.length - 1;
  return {
    type: symbol,
    query,
    start,
    end: cursorPos,
  };
}

/**
 * Reusable hook for live `@mention` and `#hashtag` autocomplete on any input/textarea.
 */
export function useMentionAutocomplete({
  value,
  onChange,
  inputRef,
  allowHashtags = true,
  extraUsers = EMPTY_ARRAY,
  disabled = false,
}) {
  const { user, suggestedUsers } = useSelector((s) => s.auth || {});
  const [trigger, setTrigger] = useState(null);
  const [items, setItems] = useState(EMPTY_ARRAY);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [allTags, setAllTags] = useState(() => cachedTrendingTags || EMPTY_ARRAY);
  const dismissedStartRef = useRef(null);
  const allTagsRef = useRef(allTags);
  allTagsRef.current = allTags;

  // Local user pool for instant `@` suggestions before network responds
  const localUsers = useMemo(() => {
    const seen = new Set();
    const out = [];
    const pushUser = (u) => {
      if (!u || typeof u !== "object" || !u.username) return;
      const key = String(u._id || u.username).toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(u);
    };

    (extraUsers || EMPTY_ARRAY).forEach(pushUser);
    (suggestedUsers || EMPTY_ARRAY).forEach(pushUser);
    (user?.following || EMPTY_ARRAY).forEach(pushUser);
    return out;
  }, [extraUsers, suggestedUsers, user?.following]);

  const localUsersRef = useRef(localUsers);
  localUsersRef.current = localUsers;

  const updateTriggerFromElement = useCallback(
    (el, nextValue) => {
      if (disabled || !el) {
        setTrigger(null);
        return;
      }
      const val = typeof nextValue === "string" ? nextValue : el.value;
      const pos = el.selectionStart ?? val.length;
      const found = findActiveTrigger(val, pos, allowHashtags);

      if (!found) {
        dismissedStartRef.current = null;
        setTrigger(null);
        return;
      }
      if (dismissedStartRef.current === found.start) {
        setTrigger(null);
        return;
      }
      setTrigger(found);
    },
    [allowHashtags, disabled]
  );

  // Sync trigger if value is cleared externally (e.g. message sent)
  useEffect(() => {
    if (!value || disabled) {
      setTrigger((prev) => (prev === null ? prev : null));
      dismissedStartRef.current = null;
    }
  }, [value, disabled]);

  // Fetch / filter suggestions whenever active trigger changes
  useEffect(() => {
    if (!trigger || disabled) {
      setItems((prev) => (prev.length === 0 ? prev : EMPTY_ARRAY));
      setLoading((prev) => (prev ? false : prev));
      return undefined;
    }

    setActiveIndex(0);

    if (trigger.type === "#") {
      let cancelled = false;
      const q = trigger.query.toLowerCase();

      const applyTagFilter = (list) => {
        const filtered = list
          .filter((t) => !q || t.tag.toLowerCase().includes(q))
          .sort((a, b) => {
            const aPref = q && a.tag.toLowerCase().startsWith(q) ? 1 : 0;
            const bPref = q && b.tag.toLowerCase().startsWith(q) ? 1 : 0;
            if (aPref !== bPref) return bPref - aPref;
            return (b.count || 0) - (a.count || 0);
          })
          .slice(0, 6);
        setItems(filtered.map((t) => ({ kind: "tag", ...t })));
      };

      const cachedNow = allTagsRef.current;
      if (cachedNow.length > 0) {
        applyTagFilter(cachedNow);
        setLoading(false);
      } else {
        setLoading(true);
      }

      fetchTrendingTagsCached().then((tags) => {
        if (cancelled) return;
        setAllTags(tags);
        applyTagFilter(tags);
        setLoading(false);
      });

      return () => {
        cancelled = true;
      };
    }

    // `@mention` trigger
    const q = trigger.query.toLowerCase();
    const localMatches = localUsersRef.current
      .filter((u) => {
        if (!q) return true;
        const uname = (u.username || "").toLowerCase();
        const fname = (u.fullName || "").toLowerCase();
        return uname.includes(q) || fname.includes(q);
      })
      .sort((a, b) => {
        const aPref = q && (a.username || "").toLowerCase().startsWith(q) ? 1 : 0;
        const bPref = q && (b.username || "").toLowerCase().startsWith(q) ? 1 : 0;
        return bPref - aPref;
      })
      .slice(0, 6);

    setItems(localMatches.map((u) => ({ kind: "user", user: u })));

    if (q.length < 1) {
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(
          apiUrl(`/api/v1/user/search?q=${encodeURIComponent(trigger.query)}&limit=6`),
          { withCredentials: true, signal: controller.signal }
        );
        const remote = (res.data?.users || []).filter((u) => u?.username);
        // Merge remote + local matches cleanly without duplicates
        const seen = new Set();
        const merged = [];
        [...localMatches, ...remote].forEach((u) => {
          const key = String(u._id || u.username).toLowerCase();
          if (seen.has(key)) return;
          seen.add(key);
          merged.push(u);
        });
        setItems(merged.slice(0, 6).map((u) => ({ kind: "user", user: u })));
      } catch (err) {
        if (err.code !== "ERR_CANCELED") {
          // keep local matches silently
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trigger, disabled]);

  const close = useCallback(() => {
    if (trigger) dismissedStartRef.current = trigger.start;
    setTrigger(null);
  }, [trigger]);

  // Dismiss popup when clicking/tapping anywhere outside the input and dropdown
  // (without setting dismissedStartRef, so re-focusing the input opens it again!)
  useEffect(() => {
    if (!trigger || disabled || typeof document === "undefined") return undefined;
    const handlePointerDown = (e) => {
      const target = e.target;
      if (inputRef?.current && inputRef.current.contains(target)) return;
      if (target instanceof Element && target.closest("[data-mention-dropdown='true']")) return;
      setTrigger(null);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [trigger, disabled, inputRef]);

  const selectItem = useCallback(
    (item) => {
      if (!trigger || !item) return;
      const token =
        item.kind === "user"
          ? `@${item.user.username} `
          : `#${item.tag} `;

      const currentVal = String(value || "");
      const before = currentVal.slice(0, trigger.start);
      const after = currentVal.slice(trigger.end);
      // Avoid double space if cursor already preceded a space
      const safeAfter = after.startsWith(" ") ? after.slice(1) : after;
      const nextVal = `${before}${token}${safeAfter}`;
      const nextCaret = before.length + token.length;

      onChange(nextVal);
      setTrigger(null);
      dismissedStartRef.current = null;

      requestAnimationFrame(() => {
        const el = inputRef?.current;
        if (el) {
          el.focus();
          try {
            el.setSelectionRange(nextCaret, nextCaret);
          } catch {
            // ignore unsupported input types
          }
        }
      });
    },
    [trigger, value, onChange, inputRef]
  );

  const isOpen = Boolean(trigger && !disabled && (items.length > 0 || loading));

  const handleKeyDown = useCallback(
    (e) => {
      if (!isOpen || items.length === 0) return false;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % items.length);
        return true;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        selectItem(items[activeIndex] || items[0]);
        return true;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
        return true;
      }
      return false;
    },
    [isOpen, items, activeIndex, selectItem, close]
  );

  const bindHandlers = {
    onFocus: (e) => {
      dismissedStartRef.current = null;
      updateTriggerFromElement(e.currentTarget);
    },
    onBlur: () => {
      window.setTimeout(() => {
        if (document.activeElement !== inputRef?.current) {
          setTrigger(null);
        }
      }, 120);
    },
    onSelect: (e) => updateTriggerFromElement(e.currentTarget),
    onClick: (e) => {
      dismissedStartRef.current = null;
      updateTriggerFromElement(e.currentTarget);
    },
    onKeyUp: (e) => {
      if (["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(e.key)) return;
      updateTriggerFromElement(e.currentTarget);
    },
  };

  return {
    isOpen,
    trigger,
    items,
    loading,
    activeIndex,
    setActiveIndex,
    selectItem,
    close,
    handleKeyDown,
    updateTriggerFromElement,
    bindHandlers,
  };
}

const MentionAutocomplete = ({ state, placement = "top", className = "" }) => {
  if (!state?.isOpen) return null;

  const { trigger, items, loading, activeIndex, setActiveIndex, selectItem } = state;
  const posClass =
    placement === "bottom"
      ? "top-full mt-2 left-0 right-0"
      : "bottom-full mb-2 left-0 right-0";

  return (
    <div
      role="listbox"
      data-mention-dropdown="true"
      aria-label={trigger?.type === "#" ? "Hashtag suggestions" : "User mention suggestions"}
      className={`absolute ${posClass} z-[120] max-h-60 overflow-y-auto scroll-hide rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_22px_56px_-16px_rgba(0,0,0,0.65)] p-1.5 animate-in fade-in duration-120 ${className}`}
    >
      <div className="flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
        <span>{trigger?.type === "#" ? "Trending Hashtags" : "Mention someone"}</span>
        {loading && <Loader2 className="size-3 animate-spin text-[var(--primary)]" />}
      </div>

      {items.length === 0 && loading ? (
        <div className="px-3 py-3 text-xs text-[var(--muted-foreground)] text-center">
          Searching…
        </div>
      ) : (
        <div className="space-y-0.5">
          {items.map((item, idx) => {
            const active = idx === activeIndex;
            if (item.kind === "user") {
              const u = item.user;
              const name = getDisplayName(u);
              return (
                <button
                  key={u._id || u.username}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectItem(item)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--primary)]/15 text-[var(--foreground)]"
                      : "hover:bg-[var(--surface-2)] text-[var(--foreground)]"
                  }`}
                >
                  <Avatar className="size-8 border border-[var(--border)] shrink-0">
                    <AvatarImage src={u.profilePicture} />
                    <AvatarFallback className="text-[11px] font-bold">
                      {name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">{name}</p>
                    <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                      @{u.username}
                    </p>
                  </div>
                </button>
              );
            }

            return (
              <button
                key={item.tag}
                type="button"
                role="option"
                aria-selected={active}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selectItem(item)}
                className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--primary)]/15 text-[var(--foreground)]"
                    : "hover:bg-[var(--surface-2)] text-[var(--foreground)]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="size-7 rounded-lg bg-[var(--primary)]/15 border border-[var(--primary)]/25 flex items-center justify-center shrink-0">
                    <Hash className="size-3.5 text-[var(--primary)]" />
                  </div>
                  <span className="text-xs font-semibold truncate">#{item.tag}</span>
                </div>
                {item.count > 0 && (
                  <span className="text-[10.5px] text-[var(--muted-foreground)] px-2 py-0.5 rounded-full bg-[var(--surface-2)] shrink-0">
                    {item.count} {item.count === 1 ? "post" : "posts"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MentionAutocomplete;
