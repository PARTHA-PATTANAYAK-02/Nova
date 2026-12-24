export const PULSE_TOPICS = [
  { id: "tech", label: "Tech" },
  { id: "coding", label: "Coding" },
  { id: "career", label: "Career" },
  { id: "ideas", label: "Ideas" },
  { id: "science", label: "Science" },
  { id: "lifestyle", label: "Lifestyle" },
  { id: "general", label: "General" },
];

export const PULSE_TOPIC_LABELS = PULSE_TOPICS.reduce((acc, t) => {
  acc[t.id] = t.label;
  return acc;
}, {});

export const PULSE_MODES = [
  { id: "thought", label: "Thought", maxLen: 500, placeholder: "Share a quick thought, idea, or update… (#hashtags, @mentions)" },
  { id: "discussion", label: "Discussion", maxLen: 2000, placeholder: "Start a meaningful conversation, ask a question, or share your perspective…" },
  { id: "poll", label: "Poll", maxLen: 500, placeholder: "Add optional context for your poll…" },
];

export const POLL_DURATIONS = [
  { val: 24, label: "24h" },
  { val: 72, label: "3d" },
  { val: 168, label: "7d" },
  { val: 0, label: "No expiry" },
];

export function formatShortTime(dateStr) {
  if (!dateStr) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 60) return "now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d`;
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
