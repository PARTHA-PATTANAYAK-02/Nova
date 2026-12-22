import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
  Check,
  ChevronLeft,
  Copy,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { apiUrl } from "@/lib/api";
import { getDisplayName } from "@/lib/utils";
import VoiceDictationButton from "@/components/common/VoiceDictationButton";

const MAX_STORED_MESSAGES = 40;

const QUICK_PROMPTS = [
  {
    label: "Story Card guide",
    prompt: "How do I create and share a Story Card on NOVA?",
  },
  {
    label: "Privacy & Sessions",
    prompt: "Where can I check my active login sessions and privacy settings?",
  },
  {
    label: "Cool bio ideas",
    prompt: "Write 3 short aesthetic bio ideas for my NOVA profile.",
  },
  {
    label: "Caption + hashtags",
    prompt: "Give me a chill evening vibe caption with 5 trending hashtags.",
  },
];

function getStorageKey(userId) {
  return userId ? `nova_ai_chat_${userId}` : "nova_ai_chat_guest";
}

function loadMessages(userId) {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(-MAX_STORED_MESSAGES) : [];
  } catch {
    return [];
  }
}

function saveMessages(userId, list) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getStorageKey(userId),
      JSON.stringify(list.slice(-MAX_STORED_MESSAGES))
    );
    window.dispatchEvent(new CustomEvent("nova:ai-history-updated", { detail: userId }));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Safe inline formatter: supports **bold** and `code` without dangerouslySetInnerHTML.
 */
function renderInline(text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--foreground)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md bg-[var(--surface)] border border-[var(--border)] text-[11.5px] font-mono text-[var(--primary)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function AiFormattedText({ text }) {
  const lines = String(text || "").split("\n");
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pl-0.5">
              <span className="mt-[7px] size-1.5 rounded-full bg-[var(--primary)] shrink-0" />
              <span className="flex-1">{renderInline(bulletMatch[1])}</span>
            </div>
          );
        }
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

export const NovaAiOrb = ({ size = "md", className = "" }) => {
  const dim =
    size === "lg"
      ? "size-14"
      : size === "sm"
      ? "size-9"
      : "size-10";
  const iconDim =
    size === "lg"
      ? "size-6"
      : size === "sm"
      ? "size-4"
      : "size-4.5";

  return (
    <div
      className={`relative ${dim} rounded-full p-[2px] shrink-0 bg-gradient-to-tr from-indigo-500 via-fuchsia-500 to-cyan-400 shadow-[0_0_18px_rgba(139,92,246,0.35)] ${className}`}
    >
      <div className="size-full rounded-full bg-[var(--surface)] flex items-center justify-center">
        <Sparkles className={`${iconDim} text-cyan-400`} strokeWidth={2.2} />
      </div>
    </div>
  );
};

const NovaAiPanel = ({ user, showWindow, onBack, embedded = false, onClose }) => {
  const [messages, setMessages] = useState(() => loadMessages(user?._id));
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [remaining, setRemaining] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const endRef = useRef(null);
  const inputRef = useRef(null);

  // Reload user-scoped history when user changes
  useEffect(() => {
    setMessages(loadMessages(user?._id));
  }, [user?._id]);

  // Keep embedded widget & /chat thread synced without infinite loops
  const skipNextSaveRef = useRef(false);
  useEffect(() => {
    const sync = (e) => {
      if (e?.detail && user?._id && String(e.detail) !== String(user._id)) return;
      const latest = loadMessages(user?._id);
      skipNextSaveRef.current = true;
      setMessages((prev) =>
        prev.length === latest.length && prev[prev.length - 1]?.id === latest[latest.length - 1]?.id
          ? prev
          : latest
      );
    };
    window.addEventListener("nova:ai-history-updated", sync);
    return () => window.removeEventListener("nova:ai-history-updated", sync);
  }, [user?._id]);

  // Persist history
  useEffect(() => {
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveMessages(user?._id, messages);
  }, [user?._id, messages]);

  // Auto-scroll to latest message
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Focus input when opened on desktop
  useEffect(() => {
    if (showWindow && window.innerWidth >= 768) {
      inputRef.current?.focus();
    }
  }, [showWindow]);

  const sendMessage = async (rawText) => {
    const clean = String(rawText ?? input).trim();
    if (!clean || loading) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean,
      ts: Date.now(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const historyPayload = messages
        .filter((m) => !m.isError)
        .slice(-8)
        .map((m) => ({
          role: m.role === "user" ? "user" : "assistant",
          text: m.text,
        }));

      const res = await axios.post(
        apiUrl("/api/v1/ai/chat"),
        { message: clean, history: historyPayload },
        { withCredentials: true }
      );

      if (typeof res.data?.remaining === "number") {
        setRemaining(res.data.remaining);
      }

      const aiMsg = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: res.data?.reply || "I'm here! Try asking me anything about NOVA.",
        ts: Date.now(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const errText =
        err?.response?.data?.message ||
        "Nova AI couldn't respond right now. Please try again.";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: errText,
          isError: true,
          ts: Date.now(),
        },
      ]);
      if (err?.response?.status === 429) {
        toast.warning(errText);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      toast.success("Copied!");
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast.error("Couldn't copy text.");
    }
  };

  const handleClear = () => {
    if (messages.length === 0) return;
    setMessages([]);
    saveMessages(user?._id, []);
    toast.success("Nova AI chat cleared.");
  };

  const firstName = getDisplayName(user, "friend").split(" ")[0];

  return (
    <section
      className={
        embedded
          ? "flex flex-col h-full min-h-0 bg-[var(--surface)] text-[var(--foreground)]"
          : `nova-chat__window ${showWindow ? "is-visible" : ""}`
      }
    >
      {/* Header */}
      <div
        className={
          embedded
            ? "flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border)]/70 bg-[var(--surface-2)]/40 shrink-0"
            : "nova-chat__window-head"
        }
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {!embedded && (
            <button
              type="button"
              onClick={onBack}
              className="md:hidden p-1.5 -ml-1 rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
              aria-label="Back to chats"
            >
              <ChevronLeft className="size-5" />
            </button>
          )}

          <NovaAiOrb size="sm" />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-[var(--foreground)] truncate">
                Nova AI
              </h2>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-gradient-to-r from-indigo-500/20 via-fuchsia-500/20 to-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                Assistant
              </span>
            </div>
            <p className="text-[11px] text-[var(--muted-foreground)] truncate">
              {loading
                ? "Thinking…"
                : remaining !== null
                ? `App guide & creator help · ${remaining} left/hr`
                : "App guide, captions, bios & reply help"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              className="p-2 rounded-full text-[var(--muted-foreground)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Clear AI chat"
              aria-label="Clear AI chat"
            >
              <Trash2 className="size-4" />
            </button>
          )}
          {embedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
              title="Close Nova AI"
              aria-label="Close Nova AI"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 scroll-hide">
        {messages.length === 0 ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4 py-8">
            <NovaAiOrb size="lg" className="mb-4" />
            <h3 className="text-lg font-bold text-[var(--foreground)]">
              Hey {firstName}, ask Nova AI ✨
            </h3>
            <p className="text-xs sm:text-[13px] text-[var(--muted-foreground)] max-w-sm mt-1.5 leading-relaxed">
              Need help finding a NOVA feature, writing a killer caption, aesthetic bio,
              or a smart chat reply? I&apos;ve got you.
            </p>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-md">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => sendMessage(q.prompt)}
                  className="text-left p-3 rounded-2xl bg-[var(--surface-2)]/70 border border-[var(--border)] hover:border-[var(--primary)]/50 hover:bg-[var(--surface-2)] transition-all cursor-pointer active:scale-[0.98]"
                >
                  <p className="text-xs font-semibold text-[var(--foreground)]">
                    {q.label}
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)] line-clamp-1 mt-0.5">
                    {q.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2 ${
                  isUser ? "justify-end" : "justify-start"
                }`}
              >
                {!isUser && <NovaAiOrb size="sm" className="!size-7 mb-1" />}

                <div
                  className={`group relative max-w-[82%] sm:max-w-[74%] px-3.5 py-2.5 rounded-2xl shadow-sm ${
                    isUser
                      ? "bg-grad-btn text-white rounded-br-md"
                      : msg.isError
                      ? "bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-bl-md"
                      : "bg-[var(--surface-2)] border border-[var(--border)] text-[var(--foreground)] rounded-bl-md"
                  }`}
                >
                  {isUser ? (
                    <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>
                  ) : (
                    <AiFormattedText text={msg.text} />
                  )}

                  {!isUser && !msg.isError && (
                    <button
                      type="button"
                      onClick={() => handleCopy(msg)}
                      aria-label="Copy response"
                      className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="size-3 text-emerald-500" />
                          <span className="text-emerald-500">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}

        {loading && (
          <div className="flex items-end gap-2 justify-start">
            <NovaAiOrb size="sm" className="!size-7 mb-1" />
            <div className="px-4 py-3 rounded-2xl rounded-bl-md bg-[var(--surface-2)] border border-[var(--border)] flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-[var(--primary)] animate-bounce [animation-delay:-0.25s]" />
              <span className="size-1.5 rounded-full bg-fuchsia-400 animate-bounce [animation-delay:-0.12s]" />
              <span className="size-1.5 rounded-full bg-cyan-400 animate-bounce" />
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Composer */}
      <div className="nova-chat__composer">
        <div className="nova-chat__composer-row">
          <div className="nova-chat__input-wrap">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, 1000))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Ask Nova AI about features, bios, captions…"
              disabled={loading}
              className="nova-chat__input"
            />
          </div>
          <VoiceDictationButton
            disabled={loading}
            onTranscript={(spoken) =>
              setInput((prev) =>
                `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${spoken}`.slice(0, 1000)
              )
            }
          />
          <button
            type="button"
            onClick={() => sendMessage()}
            disabled={!input.trim() || loading}
            aria-label="Send to Nova AI"
            className="nova-chat__send disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Send className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
};

export default NovaAiPanel;
