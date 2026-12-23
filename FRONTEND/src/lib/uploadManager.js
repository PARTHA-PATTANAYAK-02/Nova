import axios from "axios";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api";
import { appendPost } from "@/redux/postSlice";

let nextUploadId = 1;
let snapshot = {
  tasks: [],
  minimized: false,
};

const listeners = new Set();
const formDataStore = new Map(); // id -> { formData, dispatch, itemCount, isScheduled, draftSnapshot, onComplete, onError }
const cleanupTimers = new Map();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeUploads(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getUploadSnapshot() {
  return snapshot;
}

function updateTask(id, patch) {
  snapshot = {
    ...snapshot,
    tasks: snapshot.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
  };
  emit();
}

export function toggleUploadMinimized() {
  snapshot = {
    ...snapshot,
    minimized: !snapshot.minimized,
  };
  emit();
}

/**
 * Moves an active foreground upload to the floating BackgroundUploadPill so the
 * user can close CreatePost and continue browsing freely.
 */
export function sendUploadToBackground(id) {
  const target = snapshot.tasks.find((t) => t.id === id);
  if (!target) return;
  snapshot = {
    ...snapshot,
    tasks: snapshot.tasks.map((t) =>
      t.id === id ? { ...t, backgrounded: true } : t
    ),
    minimized: false,
  };
  emit();
}

export function dismissUpload(id) {
  const timer = cleanupTimers.get(id);
  if (timer) {
    window.clearTimeout(timer);
    cleanupTimers.delete(id);
  }
  const target = snapshot.tasks.find((t) => t.id === id);
  if (target?.thumbUrl) {
    try {
      URL.revokeObjectURL(target.thumbUrl);
    } catch {
      // ignore revoke errors
    }
  }
  formDataStore.delete(id);
  const nextTasks = snapshot.tasks.filter((t) => t.id !== id);
  const hasBg = nextTasks.some((t) => t.backgrounded);
  snapshot = {
    tasks: nextTasks,
    minimized: hasBg ? snapshot.minimized : false,
  };
  emit();
}

async function runUpload(id) {
  const meta = formDataStore.get(id);
  if (!meta) return;

  const { formData, dispatch, itemCount, isScheduled, onComplete, onError } = meta;

  updateTask(id, {
    status: "uploading",
    progress: 0,
    errorMessage: "",
  });

  try {
    const res = await axios.post(apiUrl("/api/v1/post/addpost"), formData, {
      withCredentials: true,
      onUploadProgress: (evt) => {
        const total = evt.total || evt.event?.total || 0;
        if (total > 0) {
          const pct = Math.min(100, Math.round((evt.loaded / total) * 100));
          if (pct >= 100) {
            updateTask(id, { progress: 100, status: "processing" });
          } else {
            updateTask(id, { progress: pct, status: "uploading" });
          }
        }
      },
    });

    if (res.data?.scheduled || isScheduled) {
      toast.success("Post scheduled! Manage it from your Profile.");
    } else {
      if (res.data?.post && dispatch) {
        dispatch(appendPost(res.data.post));
      }
      toast.success(
        itemCount > 1
          ? `Carousel post with ${itemCount} items shared!`
          : "Post shared successfully!"
      );
    }

    const currentTask = snapshot.tasks.find((t) => t.id === id);
    const wasBackgrounded = Boolean(currentTask?.backgrounded);

    updateTask(id, { status: "done", progress: 100 });
    formDataStore.delete(id);

    if (!wasBackgrounded) {
      // Finished quickly while CreatePost stayed open -> close modal cleanly & skip extra pill flash
      onComplete?.();
      dismissUpload(id);
    } else {
      const timer = window.setTimeout(() => dismissUpload(id), 2600);
      cleanupTimers.set(id, timer);
    }
  } catch (error) {
    const msg =
      error?.response?.data?.message ||
      error?.message ||
      "Failed to share post.";
    const currentTask = snapshot.tasks.find((t) => t.id === id);
    const wasBackgrounded = Boolean(currentTask?.backgrounded);

    toast.error(msg);

    if (!wasBackgrounded) {
      // Keep CreatePost open with user's caption/media intact so they can retry right away
      onError?.(msg);
      dismissUpload(id);
    } else {
      updateTask(id, { status: "error", errorMessage: msg });
    }
  }
}

/**
 * Starts a post upload with live progress % while preserving 100% original file quality.
 * Stays in the foreground (CreatePost modal) until the user chooses to minimize it to background.
 */
export function reopenUploadForEdit(id) {
  const meta = formDataStore.get(id);
  const task = snapshot.tasks.find((t) => t.id === id);
  if (!meta?.draftSnapshot || typeof window === "undefined") return false;

  window.dispatchEvent(
    new CustomEvent("nova:edit-failed-upload", {
      detail: {
        draft: meta.draftSnapshot,
        errorMessage: task?.errorMessage || "Upload failed. Please review and try again.",
      },
    })
  );
  dismissUpload(id);
  return true;
}

export function startPostUpload({
  formData,
  itemCount = 1,
  isScheduled = false,
  thumbFile = null,
  draftSnapshot = null,
  dispatch,
  onComplete,
  onError,
}) {
  const id = nextUploadId++;
  let thumbUrl = null;
  if (thumbFile && thumbFile.type?.startsWith("image/")) {
    try {
      thumbUrl = URL.createObjectURL(thumbFile);
    } catch {
      thumbUrl = null;
    }
  }

  formDataStore.set(id, {
    formData,
    dispatch,
    itemCount,
    isScheduled,
    draftSnapshot,
    onComplete,
    onError,
  });

  const task = {
    id,
    status: "uploading", // "uploading" | "processing" | "done" | "error"
    progress: 0,
    itemCount,
    isScheduled,
    thumbUrl,
    backgrounded: false,
    errorMessage: "",
  };

  snapshot = {
    ...snapshot,
    tasks: [task, ...snapshot.tasks],
  };
  emit();

  runUpload(id);
  return id;
}

export function retryUpload(id) {
  if (!formDataStore.has(id)) return;
  runUpload(id);
}
