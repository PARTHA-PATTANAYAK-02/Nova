const CHAT_DRAFTS_PREFIX = "nova_chat_drafts_v1:";
const POST_DRAFT_PREFIX = "nova_post_draft_v1:";

const safeGet = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const safeSet = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
};

const safeRemove = (key) => {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
};

const chatStorageKey = (userId) => `${CHAT_DRAFTS_PREFIX}${userId || "anon"}`;
const postStorageKey = (userId) => `${POST_DRAFT_PREFIX}${userId || "anon"}`;

export const getChatDrafts = (userId) => {
  if (typeof window === "undefined" || !userId) return {};
  try {
    const raw = safeGet(chatStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

export const saveChatDraft = (userId, chatId, text) => {
  if (typeof window === "undefined" || !userId || !chatId) return {};
  const id = chatId.toString();
  const drafts = { ...getChatDrafts(userId) };
  if (text && text.trim().length > 0) {
    drafts[id] = text;
  } else {
    delete drafts[id];
  }

  if (Object.keys(drafts).length === 0) {
    safeRemove(chatStorageKey(userId));
  } else {
    safeSet(chatStorageKey(userId), JSON.stringify(drafts));
  }
  return drafts;
};

export const getPostDraft = (userId) => {
  if (typeof window === "undefined" || !userId) return "";
  return safeGet(postStorageKey(userId)) || "";
};

export const savePostDraft = (userId, caption) => {
  if (typeof window === "undefined" || !userId) return;
  if (caption && caption.trim().length > 0) {
    safeSet(postStorageKey(userId), caption);
  } else {
    safeRemove(postStorageKey(userId));
  }
};

export const clearPostDraft = (userId) => {
  if (typeof window === "undefined" || !userId) return;
  safeRemove(postStorageKey(userId));
};
