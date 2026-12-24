import React, { Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2,
  ImagePlus,
  Video,
  X,
  Upload,
  Sparkles,
  Check,
  RefreshCw,
  Wand2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Users,
  UserPlus,
  BarChart2,
  CalendarClock,
  Minimize2,
  AlertCircle,
} from "lucide-react";
import { TagIcon } from "@animateicons/react/lucide";
import AnimatedIcon from "@/components/common/AnimatedIcon";
import MentionAutocomplete, { useMentionAutocomplete } from "@/components/common/MentionAutocomplete";
import VoiceDictationButton from "@/components/common/VoiceDictationButton";
const PhotoEditorModal = lazy(() => import("@/components/feed/PhotoEditorModal"));
import ScheduleDateTimePicker from "@/components/feed/ScheduleDateTimePicker";
import { toast } from "sonner";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { apiUrl } from "@/lib/api";
import { clearPostDraft, getPostDraft, savePostDraft } from "@/lib/drafts";
import {
  getUploadSnapshot,
  sendUploadToBackground,
  startPostUpload,
  subscribeUploads,
} from "@/lib/uploadManager";
import { getDisplayName } from "@/lib/utils";

const CAPTION_MAX = 500;
const MAX_FILES = 5;
const MIN_SCHEDULE_LEAD_MS = 60 * 1000;
const MAX_SCHEDULE_LEAD_MS = 90 * 24 * 60 * 60 * 1000;

const formatLocalDateTime = (date) => {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const AI_TONES = [
  { id: "trending", label: "🔥 Trending" },
  { id: "aesthetic", label: "🌸 Aesthetic" },
  { id: "genz", label: "⚡ Gen-Z" },
  { id: "deep", label: "💭 Deep & Quotes" },
  { id: "minimal", label: "✨ Minimal" },
  { id: "humor", label: "😂 Humor" },
];

const CreatePost = ({ open, setOpen, allowErrorRestore = false }) => {
  const fileInputRef = useRef(null);
  const addMoreInputRef = useRef(null);
  const [files, setFiles] = useState([]); // [{ id, file, url, isVideo, name }]
  const [activeIdx, setActiveIdx] = useState(0);
  const [caption, setCaption] = useState("");
  const [draftRestored, setDraftRestored] = useState(false);
  // Mobile 2-step composer (1 = Media, 2 = Caption & Options); desktop stays split-view
  const [mobileStep, setMobileStep] = useState(1);

  const [loading, setLoading] = useState(false);
  const [restoreError, setRestoreError] = useState("");
  const skipDraftRestoreRef = useRef(false);
  const [activeUploadId, setActiveUploadId] = useState(null);
  const activeUploadIdRef = useRef(null);
  const uploadSnap = useSyncExternalStore(
    subscribeUploads,
    getUploadSnapshot,
    getUploadSnapshot
  );
  const fgUploadTask = activeUploadId
    ? uploadSnap.tasks.find((t) => t.id === activeUploadId && !t.backgrounded)
    : null;
  const [dragging, setDragging] = useState(false);

  // AI Caption states
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [selectedTone, setSelectedTone] = useState("trending");
  const [aiCustomPrompt, setAiCustomPrompt] = useState("");
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState(null);

  // Tagging states
  const [taggedUsers, setTaggedUsers] = useState([]); // [{ user: { _id, username, fullName, profilePicture }, x, y, mediaIndex }]
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  // Poll builder states
  const [pollEnabled, setPollEnabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [pollDurationHours, setPollDurationHours] = useState(24);

  // Schedule Post states
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [scheduleNow, setScheduleNow] = useState(Date.now());
  const [schedulePickerOpen, setSchedulePickerOpen] = useState(false);
  useEffect(() => {
    if (!scheduleEnabled) return undefined;
    setScheduleNow(Date.now());
    const timer = window.setInterval(() => setScheduleNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [scheduleEnabled]);
  const [pendingTagCoords, setPendingTagCoords] = useState(null);
  const [tagSearchQuery, setTagSearchQuery] = useState("");
  const [userSearchResults, setUserSearchResults] = useState([]);
  const [suggestedUsers, setSuggestedUsers] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  // Collaborator states ("is with" / Co-author)
  const [collaborators, setCollaborators] = useState([]); // [{ _id, username, fullName, profilePicture }]
  const [collabModalOpen, setCollabModalOpen] = useState(false);
  const [collabSearchQuery, setCollabSearchQuery] = useState("");
  const [collabSearchResults, setCollabSearchResults] = useState([]);
  const [collabSuggestedUsers, setCollabSuggestedUsers] = useState([]);
  const [searchingCollab, setSearchingCollab] = useState(false);

  const dispatch = useDispatch();
  const { user } = useSelector((s) => s.auth);
  const captionInputRef = useRef(null);
  const minimumScheduleTimestamp = scheduleNow + MIN_SCHEDULE_LEAD_MS;
  const maximumScheduleTimestamp = scheduleNow + MAX_SCHEDULE_LEAD_MS;
  const scheduleDate = scheduledAt ? new Date(scheduledAt) : null;
  const scheduleTimeError =
    scheduleEnabled && !scheduledAt
      ? "Choose a date and time to schedule this post."
      : scheduleEnabled &&
          (!scheduleDate ||
            Number.isNaN(scheduleDate.getTime()) ||
            scheduleDate.getTime() < scheduleNow + MIN_SCHEDULE_LEAD_MS)
        ? "Choose a time at least 1 minute in the future."
        : scheduleEnabled &&
            scheduleDate.getTime() > scheduleNow + MAX_SCHEDULE_LEAD_MS
          ? "Posts can be scheduled up to 90 days in advance."
          : "";

  const captionMention = useMentionAutocomplete({
    value: caption,
    onChange: (next) => setCaption(next.slice(0, CAPTION_MAX)),
    inputRef: captionInputRef,
    allowHashtags: true,
    extraUsers: collaborators,
    disabled: !open,
  });

  // Restore saved caption draft when CreatePost opens (skip when reopening a failed upload)
  useEffect(() => {
    if (!open || !user?._id) return;
    if (skipDraftRestoreRef.current) {
      skipDraftRestoreRef.current = false;
      return;
    }
    const saved = getPostDraft(user._id);
    if (saved) {
      setCaption(saved);
      setDraftRestored(true);
    } else {
      setDraftRestored(false);
    }
  }, [open, user?._id]);

  // Listen for "Edit" action on a failed background upload pill to restore every field cleanly
  useEffect(() => {
    if (!allowErrorRestore) return undefined;
    const handleEditFailed = (evt) => {
      const { draft, errorMessage } = evt?.detail || {};
      if (!draft) return;

      const restoredFiles = (draft.files || []).map((item) => {
        const freshUrl = item.file ? URL.createObjectURL(item.file) : item.url;
        const freshOriginalUrl = item.originalFile
          ? URL.createObjectURL(item.originalFile)
          : freshUrl;
        return {
          ...item,
          url: freshUrl,
          originalUrl: freshOriginalUrl,
        };
      });

      setFiles(restoredFiles);
      setActiveIdx(0);
      setCaption(draft.caption || "");
      setDraftRestored(false);
      setTaggedUsers(draft.taggedUsers || []);
      setCollaborators(draft.collaborators || []);
      setPollEnabled(Boolean(draft.pollEnabled));
      setPollQuestion(draft.pollQuestion || "");
      setPollOptions(
        Array.isArray(draft.pollOptions) && draft.pollOptions.length >= 2
          ? draft.pollOptions
          : ["", ""]
      );
      setPollDurationHours(
        typeof draft.pollDurationHours === "number" ? draft.pollDurationHours : 24
      );
      setScheduleEnabled(Boolean(draft.scheduleEnabled));
      setScheduledAt(draft.scheduledAt || "");
      setRestoreError(errorMessage || "Upload failed. Please fix and try again.");
      setMobileStep(restoredFiles.length > 0 ? 2 : 1);
      skipDraftRestoreRef.current = true;
      setOpen(true);
    };

    window.addEventListener("nova:edit-failed-upload", handleEditFailed);
    return () => window.removeEventListener("nova:edit-failed-upload", handleEditFailed);
  }, [allowErrorRestore, setOpen]);

  // Auto-save caption draft while typing (debounced)
  useEffect(() => {
    if (!open || !user?._id) return undefined;
    const timer = setTimeout(() => {
      savePostDraft(user._id, caption);
    }, 250);
    return () => clearTimeout(timer);
  }, [open, user?._id, caption]);

  // Fetch suggested users for tagging when tag modal opens
  useEffect(() => {
    if (!tagModalOpen) return;
    axios
      .get(apiUrl("/api/v1/user/suggested?type=tag"), { withCredentials: true })
      .then((res) => {
        if (res.data?.success) setSuggestedUsers(res.data.users || []);
      })
      .catch(() => {});
  }, [tagModalOpen]);

  // Search users for tagging with debounce
  useEffect(() => {
    if (!tagModalOpen) return;
    const q = tagSearchQuery.trim();
    if (q.length < 2) {
      setUserSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const res = await axios.get(
          apiUrl(`/api/v1/user/search?type=tag&q=${encodeURIComponent(q)}`),
          { withCredentials: true }
        );
        if (res.data?.success) {
          setUserSearchResults(res.data.users || []);
        }
      } catch (err) {
        console.error("Search users error:", err);
      } finally {
        setSearchingUsers(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [tagSearchQuery, tagModalOpen]);

  // Fetch suggested users for collaboration (mutual followers) when collab modal opens
  useEffect(() => {
    if (!collabModalOpen) return;
    axios
      .get(apiUrl("/api/v1/user/suggested?type=collab"), { withCredentials: true })
      .then((res) => {
        if (res.data?.success) setCollabSuggestedUsers(res.data.users || []);
      })
      .catch(() => {});
  }, [collabModalOpen]);

  // Search users for collaboration (mutual followers) with debounce
  useEffect(() => {
    if (!collabModalOpen) return;
    const q = collabSearchQuery.trim();
    if (q.length < 2) {
      setCollabSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingCollab(true);
      try {
        const res = await axios.get(
          apiUrl(`/api/v1/user/search?type=collab&q=${encodeURIComponent(q)}`),
          { withCredentials: true }
        );
        if (res.data?.success) {
          setCollabSearchResults(res.data.users || []);
        }
      } catch (err) {
        console.error("Search collab error:", err);
      } finally {
        setSearchingCollab(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [collabSearchQuery, collabModalOpen]);

  const handleAddCollaborator = (userToCollab) => {
    if (!userToCollab) return;
    const userId = userToCollab._id || userToCollab.id;
    if (collaborators.some((c) => (c._id || c) === userId)) {
      toast.info(`${getDisplayName(userToCollab)} is already invited as collaborator.`);
      setCollabModalOpen(false);
      return;
    }
    setCollaborators((prev) => [
      ...prev,
      {
        _id: userId,
        username: userToCollab.username,
        fullName: userToCollab.fullName,
        profilePicture: userToCollab.profilePicture,
      },
    ]);
    toast.success(`Added ${getDisplayName(userToCollab)} as co-author 🤝`);
    setCollabModalOpen(false);
    setCollabSearchQuery("");
  };

  const handleRemoveCollaborator = (userIdToRemove) => {
    setCollaborators((prev) =>
      prev.filter((c) => (c._id || c) !== userIdToRemove)
    );
  };

  const handleAddTag = (userToTag) => {
    if (!userToTag) return;
    const userId = userToTag._id || userToTag.id;
    const alreadyTagged = taggedUsers.some(
      (t) => (t.user._id || t.user) === userId && t.mediaIndex === activeIdx
    );
    if (alreadyTagged) {
      toast.info(`${getDisplayName(userToTag)} is already tagged on this item.`);
      setTagModalOpen(false);
      setPendingTagCoords(null);
      return;
    }

    const coords = pendingTagCoords || { x: 50, y: 50 };
    setTaggedUsers((prev) => [
      ...prev,
      {
        user: {
          _id: userId,
          username: userToTag.username,
          fullName: userToTag.fullName,
          profilePicture: userToTag.profilePicture,
        },
        x: coords.x,
        y: coords.y,
        mediaIndex: activeIdx,
      },
    ]);
    toast.success(`Tagged ${getDisplayName(userToTag)} ✨`);
    setTagModalOpen(false);
    setPendingTagCoords(null);
    setTagSearchQuery("");
  };

  const removeTag = (userIdToRemove, mediaIdx) => {
    setTaggedUsers((prev) =>
      prev.filter(
        (t) =>
          !(
            (t.user._id || t.user) === userIdToRemove &&
            (mediaIdx === undefined || t.mediaIndex === mediaIdx)
          )
      )
    );
  };

  // Clean up blob URLs on unmount or when files change
  useEffect(() => {
    return () => {
      files.forEach((f) => {
        if (f.url) URL.revokeObjectURL(f.url);
      });
    };
  }, []);

  const addFilesToState = (selectedFiles) => {
    if (!selectedFiles || selectedFiles.length === 0) return;

    const availableSlots = MAX_FILES - files.length;
    if (availableSlots <= 0) {
      toast.error(`Maximum ${MAX_FILES} photos or videos allowed per post.`);
      return;
    }

    const filesToProcess = Array.from(selectedFiles).slice(0, availableSlots);
    if (selectedFiles.length > availableSlots) {
      toast.info(`Only ${availableSlots} more file(s) can be added (max ${MAX_FILES}).`);
    }

    const validNewItems = [];
    for (const f of filesToProcess) {
      const isVideo = f.type.startsWith("video/");
      const isImage = f.type.startsWith("image/");
      if (!isImage && !isVideo) {
        toast.error(`"${f.name}" is not a supported image or video.`);
        continue;
      }
      if (isVideo && f.size > 50 * 1024 * 1024) {
        toast.error(`"${f.name}" exceeds 50 MB video limit.`);
        continue;
      }
      if (isImage && f.size > 10 * 1024 * 1024) {
        toast.error(`"${f.name}" exceeds 10 MB image limit.`);
        continue;
      }

      const url = URL.createObjectURL(f);
      validNewItems.push({
        id: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file: f,
        url,
        isVideo,
        name: f.name,
      });
    }

    if (validNewItems.length > 0) {
      setFiles((prev) => {
        const next = [...prev, ...validNewItems];
        setActiveIdx(next.length - 1);
        return next;
      });
    }
  };

  const removeFile = (idToRemove, e) => {
    e?.stopPropagation?.();
    setFiles((prev) => {
      const target = prev.find((item) => item.id === idToRemove);
      if (target?.url) URL.revokeObjectURL(target.url);
      if (target?.originalUrl && target.originalUrl !== target.url) {
        URL.revokeObjectURL(target.originalUrl);
      }
      const next = prev.filter((item) => item.id !== idToRemove);
      if (activeIdx >= next.length) {
        setActiveIdx(Math.max(0, next.length - 1));
      }
      return next;
    });
  };

  const clearAllFiles = () => {
    files.forEach((f) => {
      if (f.url) URL.revokeObjectURL(f.url);
      if (f.originalUrl && f.originalUrl !== f.url) {
        URL.revokeObjectURL(f.originalUrl);
      }
    });
    setFiles([]);
    setActiveIdx(0);
    setEditorOpen(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (addMoreInputRef.current) addMoreInputRef.current.value = "";
  };

  const handleApplyPhotoEdit = ({ file: editedFile, url: editedUrl, edit }) => {
    setFiles((prev) =>
      prev.map((item, idx) => {
        if (idx !== activeIdx) return item;
        const originalFile = item.originalFile || item.file;
        const originalUrl = item.originalUrl || item.url;
        // Revoke previous edited blob URL (keep originalUrl alive for non-destructive re-edits)
        if (item.url && item.url !== originalUrl) {
          URL.revokeObjectURL(item.url);
        }
        return {
          ...item,
          file: editedFile,
          url: editedUrl,
          name: editedFile.name,
          originalFile,
          originalUrl,
          editSettings: edit,
        };
      })
    );
  };

  const fileChangeHandler = (e) => {
    const list = e.target.files;
    if (list && list.length > 0) {
      addFilesToState(list);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const list = e.dataTransfer.files;
    if (list && list.length > 0) {
      addFilesToState(list);
    }
  };

  const resetForm = (clearSavedDraft = false) => {
    clearAllFiles();
    setCaption("");
    setDraftRestored(false);
    if (clearSavedDraft && user?._id) {
      clearPostDraft(user._id);
    }
    setLoading(false);
    setRestoreError("");
    setActiveUploadId(null);
    activeUploadIdRef.current = null;
    setDragging(false);
    setMobileStep(1);
    setAiPanelOpen(false);
    setAiSuggestion(null);
    setAiCustomPrompt("");
    setPollEnabled(false);
    setPollQuestion("");
    setPollOptions(["", ""]);
    setPollDurationHours(24);
    setScheduleEnabled(false);
    setScheduledAt("");
    setTaggedUsers([]);
    setPendingTagCoords(null);
    setTagModalOpen(false);
    setTagSearchQuery("");
    setCollaborators([]);
    setCollabModalOpen(false);
    setCollabSearchQuery("");
  };

  const handleMinimizeUpload = () => {
    const id = activeUploadIdRef.current;
    if (!id) return;
    sendUploadToBackground(id);
    activeUploadIdRef.current = null;
    setActiveUploadId(null);
    setLoading(false);
    setOpen(false);
    resetForm(true);
  };

  const handleClose = (published = false) => {
    if (generatingAi) return;
    if (loading && activeUploadIdRef.current && published !== true) {
      // Minimize seamlessly to background instead of blocking or dropping upload
      handleMinimizeUpload();
      return;
    }
    const isPublished = published === true;
    if (!isPublished && user?._id) {
      savePostDraft(user._id, caption);
    }
    setOpen(false);
    resetForm(isPublished);
  };

  const handleGenerateAiCaption = async (toneOverride) => {
    try {
      setGeneratingAi(true);
      const toneToUse = toneOverride || selectedTone;
      const fd = new FormData();
      fd.append("tone", toneToUse);

      const promptText = aiCustomPrompt.trim() || caption.trim();
      if (promptText) {
        fd.append("prompt", promptText);
      }

      // If active media is an image, or first media is an image, use it for Gemini vision
      const activeFile = files[activeIdx]?.file;
      const imageToUse = (activeFile && activeFile.type?.startsWith("image/"))
        ? activeFile
        : files.find((f) => f.file.type?.startsWith("image/"))?.file;

      if (imageToUse) {
        fd.append("image", imageToUse);
      }

      const res = await axios.post(apiUrl("/api/v1/post/ai-caption"), fd, {
        headers: { "Content-Type": "multipart/form-data" },
        withCredentials: true,
      });

      if (res.data?.success) {
        setAiSuggestion(res.data);
        const isGemini = res.data.model && res.data.model.includes("gemini");
        toast.success(
          isGemini
            ? "✨ Generated with Gemini Vision!"
            : "✨ AI Caption & Hashtags ready!",
        );
      }
    } catch (err) {
      console.error("AI Caption error:", err);
      toast.error(
        err?.response?.data?.message || "Could not generate AI caption.",
      );
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleApplyAiCaption = () => {
    if (!aiSuggestion) return;
    const textToApply =
      aiSuggestion.fullText ||
      `${aiSuggestion.caption || ""}\n\n${(aiSuggestion.hashtags || []).join(" ")}`.trim();
    setCaption(textToApply.slice(0, CAPTION_MAX));
    toast.success("AI Caption applied to post! ✨");
    setAiPanelOpen(false);
  };

  const createPostHandler = async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      toast.error("You're offline. Reconnect to internet to share posts.");
      return;
    }
    if (files.length === 0) {
      toast.error("Please select at least one photo or video.");
      return;
    }
    try {
      setLoading(true);
      const fd = new FormData();
      fd.append("caption", caption);

      // Append all selected files to 'media' array
      files.forEach((item) => {
        fd.append("media", item.file);
      });

      // Append tagged users
      if (taggedUsers.length > 0) {
        fd.append(
          "taggedUsers",
          JSON.stringify(
            taggedUsers.map((t) => ({
              user: t.user._id || t.user,
              x: t.x,
              y: t.y,
              mediaIndex: t.mediaIndex,
            }))
          )
        );
      }

      // Append collaborators ("is with" / co-authors)
      if (collaborators.length > 0) {
        fd.append(
          "collaborators",
          JSON.stringify(collaborators.map((c) => c._id || c.id))
        );
      }

      // Append optional interactive poll
      if (pollEnabled) {
        const cleanOpts = pollOptions
          .map((o) => o.trim())
          .filter(Boolean);
        const uniqueOpts = [...new Set(cleanOpts)];
        if (uniqueOpts.length < 2) {
          toast.error("Please add at least 2 unique poll options (or turn off Poll).");
          setLoading(false);
          return;
        }
        fd.append(
          "poll",
          JSON.stringify({
            question: pollQuestion.trim(),
            options: uniqueOpts.slice(0, 4),
            durationHours: pollDurationHours || null,
          })
        );
      }

      // Append optional scheduled publish time
      if (scheduleEnabled) {
        const dt = scheduledAt ? new Date(scheduledAt) : null;
        const now = Date.now();
        if (
          !dt ||
          Number.isNaN(dt.getTime()) ||
          dt.getTime() < now + MIN_SCHEDULE_LEAD_MS ||
          dt.getTime() > now + MAX_SCHEDULE_LEAD_MS
        ) {
          toast.error(
            scheduleTimeError || "Choose a valid date/time at least 1 minute in the future."
          );
          setLoading(false);
          return;
        }
        fd.append("scheduledFor", dt.toISOString());
      }

      // Keep a full snapshot so if the upload fails after minimizing (e.g. invalid schedule time),
      // the user can tap "Edit" on the upload pill, fix the issue, and re-share without losing anything.
      const draftSnapshot = {
        files: files.map((item) => ({
          id: item.id,
          file: item.file,
          originalFile: item.originalFile || null,
          isVideo: item.isVideo,
          name: item.name,
          editSettings: item.editSettings || null,
        })),
        caption,
        taggedUsers,
        collaborators,
        pollEnabled,
        pollQuestion,
        pollOptions,
        pollDurationHours,
        scheduleEnabled,
        scheduledAt,
      };

      setRestoreError("");

      // Stay in CreatePost showing live progress % + a Minimize button so the user
      // can either wait right here or send the upload to the background pill.
      const thumbItem = files.find((item) => !item.isVideo) || null;
      const uploadId = startPostUpload({
        formData: fd,
        itemCount: files.length,
        isScheduled: scheduleEnabled,
        thumbFile: thumbItem?.file || null,
        draftSnapshot,
        dispatch,
        onComplete: () => {
          activeUploadIdRef.current = null;
          setActiveUploadId(null);
          setLoading(false);
          setOpen(false);
          resetForm(true);
        },
        onError: (errMsg) => {
          activeUploadIdRef.current = null;
          setActiveUploadId(null);
          setRestoreError(errMsg || "Upload failed. Please fix and try again.");
          setLoading(false);
        },
      });
      activeUploadIdRef.current = uploadId;
      setActiveUploadId(uploadId);
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Failed to start upload.");
      activeUploadIdRef.current = null;
      setActiveUploadId(null);
      setLoading(false);
    }
  };

  const currentMedia = files[activeIdx];

  return (
    <>
      <Dialog open={open} onOpenChange={(val) => (!val ? handleClose() : null)}>
        <DialogContent
          className="p-0 overflow-hidden w-full max-md:inset-0 max-md:m-0 max-md:max-w-none max-md:w-screen max-md:h-[100dvh] max-md:max-h-none max-md:rounded-none max-md:border-0 max-md:shadow-none md:max-w-4xl lg:max-w-5xl md:h-[92dvh] md:max-h-[760px] md:rounded-3xl md:border md:border-[var(--border)] md:shadow-[0_32px_80px_-24px_rgba(0,0,0,.5),0_8px_30px_-10px_var(--glow)] flex flex-col bg-[var(--surface)] select-none"
          showCloseButton={false}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (loading || generatingAi || editorOpen) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (loading || generatingAi || editorOpen) e.preventDefault();
          }}
          onFocusOutside={(e) => {
            if (loading || generatingAi || editorOpen) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (loading || generatingAi || editorOpen) e.preventDefault();
          }}
        >
          {/* ── Mobile Sticky Instagram-style Header ── */}
          <div className="md:hidden flex items-center justify-between h-14 px-3 border-b border-[var(--border)] shrink-0 bg-[var(--surface)]">
            <div className="w-20 flex items-center justify-start">
              {mobileStep === 2 ? (
                <button
                  type="button"
                  onClick={() => setMobileStep(1)}
                  disabled={loading || generatingAi}
                  className="size-9 rounded-full flex items-center justify-center text-[var(--foreground)] hover:bg-[var(--surface-2)] active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                  aria-label="Back to media"
                >
                  <ChevronLeft size={22} strokeWidth={2.2} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleClose()}
                  disabled={loading || generatingAi}
                  className="size-9 rounded-full flex items-center justify-center text-[var(--foreground)] hover:bg-[var(--surface-2)] active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                  aria-label="Close composer"
                >
                  <X size={21} strokeWidth={2.2} />
                </button>
              )}
            </div>

            <div className="flex flex-col items-center min-w-0">
              <span className="text-[15px] font-bold tracking-tight text-[var(--foreground)] leading-tight">
                {mobileStep === 1 ? "New post" : "Write & Share"}
              </span>
              {files.length > 1 && (
                <span className="text-[10.5px] font-medium text-[var(--muted-foreground)] leading-tight">
                  {files.length} of {MAX_FILES} items
                </span>
              )}
            </div>

            <div className="w-20 flex items-center justify-end">
              {mobileStep === 1 ? (
                <button
                  type="button"
                  onClick={() => setMobileStep(2)}
                  disabled={files.length === 0 || loading}
                  className="px-3.5 py-1.5 rounded-full bg-grad-btn text-white text-[13px] font-semibold shadow-sm active:scale-95 transition-all cursor-pointer disabled:opacity-35 disabled:pointer-events-none"
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  onClick={createPostHandler}
                  disabled={loading || files.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-grad-btn text-white text-[13px] font-semibold shadow-sm active:scale-95 transition-all cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                >
                  {loading ? (
                    <span className="text-[12px] tabular-nums">
                      {fgUploadTask?.status === "processing"
                        ? "Saving…"
                        : `${fgUploadTask?.progress || 0}%`}
                    </span>
                  ) : (
                    <span>{scheduleEnabled ? "Schedule" : "Share"}</span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* ── Desktop Header (untouched) ── */}
          <div className="hidden md:flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)] shrink-0 bg-[var(--surface)]">
            <div>
              <DialogTitle className="text-base font-bold text-[var(--foreground)] tracking-tight">
                Create new post
              </DialogTitle>
              <DialogDescription className="text-xs text-[var(--muted-foreground)]">
                {files.length > 1
                  ? `Carousel post · ${files.length} of ${MAX_FILES} items`
                  : "Share a photo, video or carousel with your community"}
              </DialogDescription>
            </div>
            <button
              type="button"
              onClick={handleClose}
              disabled={loading || generatingAi}
              className="size-8 rounded-full flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              aria-label="Close dialog"
            >
              <X size={18} strokeWidth={2.2} />
            </button>
          </div>

          {/* Body Container */}
          <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-12 overflow-hidden">
            {/* ═══════════ LEFT COLUMN: MEDIA PREVIEW & CAROUSEL (7 cols on desktop; Step 1 full-screen on mobile) ═══════════ */}
            <div
              className={`md:col-span-7 bg-[#0a0a0f] flex flex-col items-center justify-between relative overflow-hidden select-none flex-1 md:flex-none md:h-full md:border-b-0 border-[var(--border)] ${
                mobileStep === 2 ? "max-md:hidden" : "max-md:h-full"
              }`}
            >
              {files.length > 0 && currentMedia ? (
                <>
                  {/* Media Viewport */}
                  <div
                    className={`flex-1 min-h-0 w-full relative flex items-center justify-center overflow-hidden bg-black/85 select-none ${
                      !currentMedia.isVideo ? "cursor-crosshair" : ""
                    }`}
                    onClick={(e) => {
                      if (currentMedia.isVideo) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
                      const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
                      setPendingTagCoords({ x, y });
                      setTagModalOpen(true);
                    }}
                  >
                    {currentMedia.isVideo ? (
                      <video
                        key={currentMedia.url}
                        src={currentMedia.url}
                        aria-label="Post video preview"
                        controls
                        playsInline
                        className="max-h-full max-w-full object-contain mx-auto"
                      />
                    ) : (
                      <img
                        key={currentMedia.url}
                        src={currentMedia.url}
                        alt="Post preview"
                        className="max-h-full max-w-full object-contain mx-auto pointer-events-none"
                      />
                    )}

                    {/* Tag Chips on Photo Preview */}
                    {taggedUsers
                      .filter((t) => t.mediaIndex === activeIdx)
                      .map((tag) => (
                        <div
                          key={tag.user._id || tag.user.username}
                          style={{ left: `${tag.x}%`, top: `${tag.y}%` }}
                          className="absolute -translate-x-1/2 -translate-y-full mb-1.5 z-30 pointer-events-auto"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/85 backdrop-blur-md border border-white/25 text-white text-[11px] font-semibold shadow-xl select-none">
                            <Avatar className="size-4 shrink-0">
                              <AvatarImage src={tag.user.profilePicture} />
                              <AvatarFallback className="text-[9px]">
                                {tag.user.username?.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span>@{tag.user.username}</span>
                            <button
                              type="button"
                              title="Remove tag"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeTag(tag.user._id, tag.mediaIndex);
                              }}
                              className="size-3.5 rounded-full bg-white/20 hover:bg-red-500 flex items-center justify-center transition-colors ml-0.5 cursor-pointer"
                            >
                              <X size={9} strokeWidth={2.5} />
                            </button>
                          </div>
                          <div className="w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-black/85 mx-auto" />
                        </div>
                      ))}

                    {/* Slide Counter Badge */}
                    {files.length > 1 && (
                      <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-white text-[11px] font-semibold tracking-wider shadow-md border border-white/10">
                        {activeIdx + 1} / {files.length}
                      </div>
                    )}

                    {/* Clear All Media Button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        clearAllFiles();
                      }}
                      title="Remove all media"
                      aria-label="Remove all media"
                      className="absolute top-3 right-3 z-20 size-7 rounded-full bg-black/70 hover:bg-red-500/90 text-white flex items-center justify-center backdrop-blur-md border border-white/15 transition-all shadow-md active:scale-90 cursor-pointer"
                    >
                      <X size={14} strokeWidth={2.2} />
                    </button>

                    {/* Tag People & Edit Photo Pill Buttons on Preview */}
                    {!currentMedia.isVideo && (
                      <>
                        <button
                          type="button"
                          title="Tag People"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingTagCoords({ x: 50, y: 50 });
                            setTagModalOpen(true);
                          }}
                          className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md border border-white/25 text-white text-[11px] font-semibold shadow-lg transition-all active:scale-95 cursor-pointer"
                        >
                          <AnimatedIcon icon={TagIcon} size={13} className="text-pink-400" />
                          <span>
                            {taggedUsers.filter((t) => t.mediaIndex === activeIdx).length > 0
                              ? `${taggedUsers.filter((t) => t.mediaIndex === activeIdx).length} Tagged`
                              : "Tap photo to tag"}
                          </span>
                        </button>

                        <button
                          type="button"
                          title="Edit photo (filters, adjust & crop)"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (document.activeElement instanceof HTMLElement) {
                              document.activeElement.blur();
                            }
                            setEditorOpen(true);
                          }}
                          className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/75 hover:bg-black/95 backdrop-blur-md border border-white/25 text-white text-[11px] font-semibold shadow-lg transition-all active:scale-95 cursor-pointer"
                        >
                          <Wand2 size={13} className="text-cyan-400" />
                          <span>{currentMedia.editSettings ? "Edited" : "Filters & Crop"}</span>
                          {currentMedia.editSettings && (
                            <span className="size-1.5 rounded-full bg-cyan-400" />
                          )}
                        </button>
                      </>
                    )}

                    {/* Carousel Arrow Navigation */}
                    {files.length > 1 && (
                      <>
                        {activeIdx > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveIdx((i) => Math.max(0, i - 1));
                            }}
                            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 size-8 rounded-full bg-black/70 hover:bg-black/95 text-white flex items-center justify-center backdrop-blur-md border border-white/20 transition-transform active:scale-90 shadow-lg cursor-pointer"
                            aria-label="Previous slide"
                          >
                            <ChevronLeft size={18} />
                          </button>
                        )}
                        {activeIdx < files.length - 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveIdx((i) => Math.min(files.length - 1, i + 1));
                            }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 size-8 rounded-full bg-black/70 hover:bg-black/95 text-white flex items-center justify-center backdrop-blur-md border border-white/20 transition-transform active:scale-90 shadow-lg cursor-pointer"
                            aria-label="Next slide"
                          >
                            <ChevronRight size={18} />
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Docked Thumbnail Strip at Bottom of Left Column */}
                  <div className="w-full px-3 py-2.5 md:py-2 bg-black/75 backdrop-blur-md border-t border-white/10 flex items-center gap-2.5 md:gap-2 overflow-x-auto no-scrollbar shrink-0 max-md:pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
                    {files.map((item, idx) => (
                      <div
                        key={item.id}
                        onClick={() => setActiveIdx(idx)}
                        className={`group/thumb relative size-14 md:size-12 shrink-0 rounded-xl overflow-hidden border-2 cursor-pointer transition-all ${
                          activeIdx === idx
                            ? "border-[var(--primary)] shadow-[0_0_12px_rgba(var(--primary-rgb),0.5)] scale-105"
                            : "border-white/15 opacity-60 hover:opacity-100"
                        }`}
                      >
                        {item.isVideo ? (
                          <video
                            src={item.url}
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        ) : (
                          <img
                            src={item.url}
                            alt=""
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        )}
                        <button
                          type="button"
                          title="Remove item"
                          onClick={(e) => removeFile(item.id, e)}
                          className="absolute top-0.5 right-0.5 size-3.5 rounded-full bg-black/80 hover:bg-red-500 text-white flex items-center justify-center transition-colors shadow-sm"
                        >
                          <X size={9} strokeWidth={2.4} />
                        </button>
                        {item.isVideo && (
                          <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/80 text-white text-[7px] font-bold">
                            VID
                          </span>
                        )}
                      </div>
                    ))}

                    {files.length < MAX_FILES && (
                      <>
                        <button
                          type="button"
                          onClick={() => addMoreInputRef.current?.click()}
                          title={`Add more (${files.length}/${MAX_FILES})`}
                          className="size-14 md:size-12 shrink-0 rounded-xl border border-dashed border-white/25 hover:border-[var(--primary)] hover:bg-white/5 text-white/60 hover:text-[var(--primary)] flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer"
                        >
                          <Plus size={15} />
                          <span className="text-[8px] font-semibold">
                            +{MAX_FILES - files.length}
                          </span>
                        </button>
                        <input
                          ref={addMoreInputRef}
                          type="file"
                          multiple
                          accept="image/*,video/*"
                          onChange={fileChangeHandler}
                          className="hidden"
                        />
                      </>
                    )}
                  </div>
                </>
              ) : (
                /* Empty Upload Dropzone */
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`w-full h-full flex flex-col items-center justify-center p-8 text-center transition-colors ${
                    dragging ? "bg-[var(--primary)]/10" : ""
                  }`}
                >
                  <div className="size-16 rounded-3xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center mb-4 text-[var(--primary)] shadow-lg">
                    {dragging ? (
                      <Upload className="size-7 animate-bounce" />
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <ImagePlus size={22} />
                        <Video size={22} />
                      </div>
                    )}
                  </div>
                  <h3 className="text-base md:text-sm font-bold text-[var(--foreground)]">
                    {dragging ? "Drop files to upload" : (
                      <>
                        <span className="md:hidden">Add photos or videos</span>
                        <span className="hidden md:inline">Drag photos and videos here</span>
                      </>
                    )}
                  </h3>
                  <p className="mt-1.5 md:mt-1 text-xs text-[var(--muted-foreground)] max-w-[260px]">
                    Share up to 5 photos or videos in a swipeable carousel
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-5 md:mt-4 flex items-center gap-2 px-5 py-2.5 md:px-4 md:py-2 rounded-full bg-grad-btn text-white text-sm md:text-xs font-semibold shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
                  >
                    <ImagePlus size={16} className="md:size-3.5" />
                    <span className="md:hidden">Choose from gallery</span>
                    <span className="hidden md:inline">Select from computer</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    onChange={fileChangeHandler}
                    className="hidden"
                  />
                </div>
              )}
            </div>

            {/* ═══════════ RIGHT COLUMN: AUTHOR, COLLABORATE, CAPTION & FOOTER (5 cols; Step 2 full-screen on mobile) ═══════════ */}
            <div
              className={`md:col-span-5 flex flex-col flex-1 md:flex-none h-full overflow-hidden md:border-l border-[var(--border)] bg-[var(--surface)] ${
                mobileStep === 1 ? "max-md:hidden" : "max-md:flex"
              }`}
            >
              {/* Author Header (Desktop only; mobile shows compact media thumbnail beside caption) */}
              <div className="hidden md:flex px-4 py-3 border-b border-[var(--border)]/60 items-center gap-2.5 shrink-0 bg-[var(--surface)]">
                <span className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-grad-btn p-[1.5px]">
                  <Avatar className="size-full">
                    <AvatarImage
                      src={user?.profilePicture}
                      alt={getDisplayName(user, "You")}
                    />
                    <AvatarFallback className="text-xs font-semibold">
                      {getDisplayName(user, "U").charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--foreground)]">
                    {getDisplayName(user, "You")}
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Post to everyone
                  </p>
                </div>
              </div>

              {/* Scrollable Right Area (mobile uses flex-col ordering so Caption is ALWAYS on top!) */}
              <div className="flex-1 overflow-y-auto p-3.5 md:p-4 flex flex-col gap-2.5 md:gap-4 md:pr-3 custom-scrollbar max-md:pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
                {/* ── Failed upload error alert banner (when reopened to fix schedule/poll/etc.) ── */}
                {restoreError && (
                  <div className="order-0 flex items-start gap-2.5 px-3 py-2.5 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-rose-300 text-xs shrink-0">
                    <AlertCircle className="size-4 shrink-0 mt-0.5 text-rose-400" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-rose-200 leading-tight">
                        Couldn't share post
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-rose-300/95">
                        {restoreError}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRestoreError("")}
                      className="size-6 rounded-full flex items-center justify-center text-rose-300/80 hover:text-white hover:bg-rose-500/20 shrink-0 cursor-pointer"
                      aria-label="Dismiss error"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
                {/* ── COLLABORATE / CO-AUTHOR ("is with") ── */}
                {/* Desktop: above caption card | Mobile: compact single-line row BELOW caption */}
                <div className="order-3 md:order-1 md:p-3.5 rounded-2xl bg-[var(--surface-2)]/60 md:bg-[var(--surface-2)]/70 border border-[var(--border)] md:space-y-2.5 max-md:px-3.5 max-md:py-3">
                  {/* Mobile compact single-line row */}
                  <button
                    type="button"
                    onClick={() => setCollabModalOpen(true)}
                    className="md:hidden w-full flex items-center justify-between gap-2.5 text-left outline-none cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="size-7 rounded-lg bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white shrink-0">
                        <Users size={14} />
                      </div>
                      <span className="text-[13.5px] font-semibold text-[var(--foreground)] truncate">
                        Add collaborator
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {collaborators.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-500/15 text-purple-400">
                          {collaborators.length}
                        </span>
                      )}
                      <ChevronRight size={16} className="text-[var(--muted-foreground)]" />
                    </div>
                  </button>

                  {/* Desktop full header + explainer */}
                  <div className="hidden md:flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="size-6 rounded-lg bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-sm">
                        <Users size={12} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[var(--foreground)]">
                          Collaborate / Co-author
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-500/15 text-purple-400">
                          is with
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="hidden md:block text-[11px] leading-relaxed text-[var(--muted-foreground)]">
                    Invite a friend to co-author. The post appears on both feeds, and the header credits: <span className="font-semibold text-[var(--foreground)]">You with @friend</span>
                  </p>

                  {collaborators.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-1">
                      {collaborators.map((c) => (
                        <div
                          key={c._id || c.username}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--surface-3)] border border-[var(--border)] text-xs shadow-sm"
                        >
                          <Avatar className="size-4 border border-[var(--border)]">
                            <AvatarImage src={c.profilePicture} />
                            <AvatarFallback className="text-[8px]">
                              {c.username?.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-semibold text-[var(--foreground)]">
                            @{c.username}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCollaborator(c._id)}
                            className="size-4 rounded-full hover:bg-red-500/20 hover:text-red-400 flex items-center justify-center transition-colors ml-0.5 cursor-pointer"
                            title="Remove collaborator"
                          >
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                      {collaborators.length < 3 && (
                        <button
                          type="button"
                          onClick={() => setCollabModalOpen(true)}
                          className="text-xs text-[var(--primary)] hover:underline font-semibold px-1 py-1 cursor-pointer"
                        >
                          + Add another
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCollabModalOpen(true)}
                      className="hidden md:flex w-full items-center justify-center gap-2 py-2 px-3 rounded-xl border border-dashed border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--surface-3)] text-xs font-semibold text-[var(--foreground)] transition-all cursor-pointer"
                    >
                      <UserPlus size={14} className="text-[var(--primary)]" />
                      <span>Invite Collaborator (is with)</span>
                    </button>
                  )}
                </div>

                {/* ── CAPTION & AI MAGIC (order-1 on mobile so it sits RIGHT at top above keyboard!) ── */}
                <div className="order-1 md:order-2 space-y-2.5 md:space-y-2 max-md:pb-1">
                  {/* Single Caption Box with mobile thumbnail beside it */}
                  <div className="flex items-start gap-3">
                    {/* Mobile compact media thumbnail preview */}
                    {currentMedia && (
                      <button
                        type="button"
                        onClick={() => setMobileStep(1)}
                        className="md:hidden relative size-14 shrink-0 rounded-xl overflow-hidden border border-[var(--border)] bg-black/80 active:scale-95 transition-transform cursor-pointer"
                        aria-label="Edit selected media"
                      >
                        {currentMedia.isVideo ? (
                          <video
                            src={currentMedia.url}
                            className="size-full object-cover pointer-events-none"
                          />
                        ) : (
                          <img
                            src={currentMedia.url}
                            alt=""
                            className="size-full object-cover pointer-events-none"
                          />
                        )}
                        {files.length > 1 && (
                          <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/80 text-white text-[9px] font-bold">
                            +{files.length - 1}
                          </span>
                        )}
                      </button>
                    )}

                    <div className="relative flex-1 min-w-0">
                      <MentionAutocomplete state={captionMention} placement="bottom" />
                      <Textarea
                        ref={captionInputRef}
                        value={caption}
                        readOnly={editorOpen}
                        inputMode={editorOpen ? "none" : undefined}
                        onChange={(e) => {
                          const next = e.target.value.slice(0, CAPTION_MAX);
                          setCaption(next);
                          captionMention.updateTriggerFromElement(e.target, next);
                        }}
                        onKeyDown={(e) => {
                          captionMention.handleKeyDown(e);
                        }}
                        {...captionMention.bindHandlers}
                        placeholder="Write a caption... (use #hashtags and @mentions)"
                        rows={4}
                        className="w-full rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] p-3 text-[15px] md:text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-[var(--primary)] resize-none min-h-[88px] md:min-h-0"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <label className="hidden md:inline text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                        Caption
                      </label>
                      <button
                        type="button"
                        onClick={() => setAiPanelOpen((prev) => !prev)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 md:px-2.5 md:py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                          aiPanelOpen
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-sm"
                            : "bg-[var(--surface-2)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] border-[var(--border)]"
                        }`}
                        title="Generate AI Caption & Hashtags"
                      >
                        <Sparkles className="size-3.5 md:size-3 text-amber-400 animate-pulse" />
                        <span>AI Magic</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      {draftRestored && caption.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCaption("");
                            setDraftRestored(false);
                            clearPostDraft(user?._id);
                            toast.success("Draft discarded");
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/12 text-emerald-500 border border-emerald-500/25 hover:bg-red-500/12 hover:text-red-400 hover:border-red-500/25 transition-colors cursor-pointer"
                          title="Click to discard saved draft"
                        >
                          <span>Draft restored</span>
                          <X size={10} />
                        </button>
                      )}
                      <span
                        className={`text-[11px] tabular-nums ${
                          caption.length > CAPTION_MAX - 50
                            ? "text-[var(--danger)]"
                            : "text-[var(--muted-foreground)]"
                        }`}
                      >
                        {caption.length}/{CAPTION_MAX}
                      </span>
                      <VoiceDictationButton
                        size="xs"
                        onTranscript={(spoken) =>
                          setCaption((prev) =>
                            `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${spoken}`.slice(0, CAPTION_MAX)
                          )
                        }
                      />
                    </div>
                  </div>

                  {/* AI MAGIC PANEL */}
                  {aiPanelOpen && (
                    <div className="p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--foreground)]">
                          <Wand2 className="size-3.5 text-[var(--primary)]" />
                          <span>AI Caption & Hashtags</span>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--primary)]/15 text-[var(--primary)]">
                          {files.some((f) => !f.isVideo) ? "Gemini Vision 👁️" : "Smart Text ✨"}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {AI_TONES.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setSelectedTone(t.id);
                              handleGenerateAiCaption(t.id);
                            }}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                              selectedTone === t.id
                                ? "bg-grad-btn text-white border-transparent shadow-sm"
                                : "bg-[var(--surface-3)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] border-[var(--border)]"
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={aiCustomPrompt}
                          onChange={(e) => setAiCustomPrompt(e.target.value)}
                          placeholder="Optional vibe, mood or idea..."
                          className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--surface-3)] border border-[var(--border)] text-sm md:text-xs text-[var(--foreground)] outline-none focus:border-[var(--primary)]"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleGenerateAiCaption();
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleGenerateAiCaption()}
                          disabled={generatingAi}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-grad-btn text-white text-xs font-semibold shadow-sm hover:scale-105 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                        >
                          {generatingAi ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <RefreshCw className="size-3" />
                          )}
                          <span>{generatingAi ? "..." : "Generate"}</span>
                        </button>
                      </div>

                      {aiSuggestion && (
                        <div className="p-2.5 rounded-xl bg-[var(--surface-3)]/90 border border-[var(--border)] space-y-2">
                          <p className="text-xs text-[var(--foreground)] leading-relaxed whitespace-pre-wrap">
                            {aiSuggestion.caption}
                          </p>
                          {aiSuggestion.hashtags?.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {aiSuggestion.hashtags.map((tag, idx) => (
                                <span
                                  key={idx}
                                  className="text-[10px] text-[var(--primary)] font-medium"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={handleApplyAiCaption}
                            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Check size={12} />
                            <span>Apply this caption</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* ── TAGGED PEOPLE SUMMARY (compact single-line row on mobile) ── */}
                {files.length > 0 && (
                  <div className="order-2 md:order-3 px-3.5 py-3 md:p-3 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] md:space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingTagCoords({ x: 50, y: 50 });
                        setTagModalOpen(true);
                      }}
                      className="md:hidden w-full flex items-center justify-between gap-2.5 text-left outline-none cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="size-7 rounded-lg bg-pink-500/15 flex items-center justify-center text-pink-400 shrink-0">
                          <AnimatedIcon icon={TagIcon} size={14} className="text-pink-400" />
                        </div>
                        <span className="text-[13.5px] font-semibold text-[var(--foreground)] truncate">
                          Tag people
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {taggedUsers.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-pink-500/15 text-pink-400">
                            {taggedUsers.length}
                          </span>
                        )}
                        <ChevronRight size={16} className="text-[var(--muted-foreground)]" />
                      </div>
                    </button>

                    <div className="hidden md:flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)]">
                        <AnimatedIcon icon={TagIcon} size={13} className="text-pink-400" />
                        <span>Tagged on Photos</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingTagCoords({ x: 50, y: 50 });
                          setTagModalOpen(true);
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-3)] hover:bg-[var(--primary)]/20 hover:text-[var(--primary)] text-xs font-medium text-[var(--foreground)] border border-[var(--border)] transition-all cursor-pointer"
                      >
                        <Plus size={11} />
                        <span>Tag Person</span>
                      </button>
                    </div>

                    {taggedUsers.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-2 md:pt-1">
                        {taggedUsers.map((t, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-3)] border border-[var(--border)] text-xs font-medium text-[var(--foreground)] shadow-sm"
                          >
                            <Avatar className="size-3.5">
                              <AvatarImage src={t.user.profilePicture} />
                              <AvatarFallback className="text-[8px]">
                                {t.user.username?.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <span>@{t.user.username}</span>
                            {files.length > 1 && (
                              <span className="text-[10px] text-[var(--muted-foreground)]">
                                #{t.mediaIndex + 1}
                              </span>
                            )}
                            <button
                              type="button"
                              title="Remove tag"
                              onClick={() => removeTag(t.user._id, t.mediaIndex)}
                              className="hover:text-red-400 transition-colors ml-0.5 cursor-pointer"
                            >
                              <X size={11} />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="hidden md:block text-xs text-[var(--muted-foreground)]">
                        No one tagged yet · click on any photo or use "+ Tag Person"
                      </p>
                    )}
                  </div>
                )}

                {/* ── OPTIONAL INTERACTIVE POLL BUILDER ── */}
                <div className="order-4 px-3.5 py-3 md:p-3 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5 md:gap-1.5 text-[13.5px] md:text-xs font-semibold text-[var(--foreground)]">
                      <span className="md:hidden size-7 rounded-lg bg-[var(--primary)]/15 flex items-center justify-center text-[var(--primary)] shrink-0">
                        <BarChart2 size={14} />
                      </span>
                      <BarChart2 size={13} className="hidden md:block text-[var(--primary)]" />
                      <span>
                        <span className="md:hidden">Add poll</span>
                        <span className="hidden md:inline">Add Interactive Poll</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPollEnabled((v) => !v)}
                      className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                        pollEnabled ? "bg-[var(--primary)]" : "bg-[var(--surface-3)] border border-[var(--border)]"
                      }`}
                      aria-label="Toggle poll"
                    >
                      <span
                        className={`block size-4 rounded-full bg-white shadow transition-transform ${
                          pollEnabled ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>

                  {pollEnabled && (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        maxLength={180}
                        value={pollQuestion}
                        onChange={(e) => setPollQuestion(e.target.value)}
                        placeholder="Ask a question (optional)…"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                      />

                      <div className="space-y-1.5">
                        {pollOptions.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              maxLength={80}
                              value={opt}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPollOptions((prev) =>
                                  prev.map((item, i) => (i === idx ? val : item))
                                );
                              }}
                              placeholder={`Option ${idx + 1}`}
                              className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                            />
                            {pollOptions.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="size-7 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                aria-label="Remove option"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                        {pollOptions.length < 4 ? (
                          <button
                            type="button"
                            onClick={() => setPollOptions((prev) => [...prev, ""])}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)]/50 text-[11px] font-semibold text-[var(--foreground)] cursor-pointer"
                          >
                            <Plus size={11} />
                            <span>Add option</span>
                          </button>
                        ) : (
                          <span className="text-[10.5px] text-[var(--muted-foreground)]">
                            Max 4 options
                          </span>
                        )}

                        <div className="flex items-center gap-1">
                          {[
                            { val: 24, label: "24h" },
                            { val: 72, label: "3d" },
                            { val: 168, label: "7d" },
                            { val: 0, label: "∞" },
                          ].map((d) => (
                            <button
                              key={d.val}
                              type="button"
                              onClick={() => setPollDurationHours(d.val)}
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border cursor-pointer transition-all ${
                                pollDurationHours === d.val
                                  ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]"
                                  : "bg-[var(--surface)] border-[var(--border)] text-[var(--muted-foreground)]"
                              }`}
                            >
                              {d.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                {/* ── OPTIONAL SCHEDULE POST (PUBLISH LATER) ── */}
                <div className="order-5 px-3.5 py-3 md:p-3 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5 md:gap-1.5 text-[13.5px] md:text-xs font-semibold text-[var(--foreground)]">
                      <span className="md:hidden size-7 rounded-lg bg-cyan-500/15 flex items-center justify-center text-cyan-400 shrink-0">
                        <CalendarClock size={14} />
                      </span>
                      <CalendarClock size={13} className="hidden md:block text-cyan-400" />
                      <span>
                        <span className="md:hidden">Schedule post</span>
                        <span className="hidden md:inline">Schedule Post (Publish Later)</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleEnabled((prev) => {
                          const next = !prev;
                          if (next && !scheduledAt) {
                            setScheduledAt(
                              formatLocalDateTime(new Date(Date.now() + 60 * 60 * 1000))
                            );
                          }
                          return next;
                        });
                      }}
                      className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                        scheduleEnabled ? "bg-[var(--primary)]" : "bg-[var(--surface-3)] border border-[var(--border)]"
                      }`}
                      aria-label="Toggle schedule post"
                    >
                      <span
                        className={`block size-4 rounded-full bg-white shadow transition-transform ${
                          scheduleEnabled ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>

                  {scheduleEnabled && (
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSchedulePickerOpen(true)}
                        aria-invalid={Boolean(scheduleTimeError)}
                        className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-left transition hover:border-[var(--primary)]/50 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/20"
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/10 text-[var(--primary)]">
                          <CalendarClock size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                            Publish date &amp; time
                          </span>
                          <span className="mt-0.5 block truncate text-xs font-semibold text-[var(--foreground)]">
                            {scheduleDate && !Number.isNaN(scheduleDate.getTime())
                              ? scheduleDate.toLocaleString(undefined, {
                                  weekday: "short",
                                  month: "short",
                                  day: "numeric",
                                  hour: "numeric",
                                  minute: "2-digit",
                                })
                              : "Choose a future date and time"}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-[var(--muted-foreground)]" />
                      </button>
                      <p
                        className={`px-1 text-[10px] ${
                          scheduleTimeError
                            ? "text-rose-400"
                            : "text-[var(--muted-foreground)]"
                        }`}
                        aria-live="polite"
                      >
                        {scheduleTimeError ||
                          "Select a future time, up to 90 days ahead."}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: "+1 hour", offsetHours: 1 },
                          { label: "Tomorrow 9 AM", preset: "tmrw9" },
                          { label: "Tomorrow 8 PM", preset: "tmrw20" },
                        ].map((q) => (
                          <button
                            key={q.label}
                            type="button"
                            onClick={() => {
                              const d = new Date();
                              if (q.offsetHours) {
                                d.setHours(d.getHours() + q.offsetHours);
                              } else {
                                d.setDate(d.getDate() + 1);
                                d.setHours(q.preset === "tmrw9" ? 9 : 20, 0, 0, 0);
                              }
                              setScheduledAt(formatLocalDateTime(d));
                            }}
                            className="px-2.5 py-1.5 rounded-full text-[10.5px] font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/5 transition-colors cursor-pointer"
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {schedulePickerOpen && (
                    <ScheduleDateTimePicker
                      value={scheduledAt}
                      minimumTimestamp={minimumScheduleTimestamp}
                      maximumTimestamp={maximumScheduleTimestamp}
                      onCancel={() => setSchedulePickerOpen(false)}
                      onConfirm={(date) => {
                        const now = Date.now();
                        if (
                          date.getTime() < now + MIN_SCHEDULE_LEAD_MS ||
                          date.getTime() > now + MAX_SCHEDULE_LEAD_MS
                        ) {
                          toast.error(
                            date.getTime() < now + MIN_SCHEDULE_LEAD_MS
                              ? "Choose a time at least 1 minute in the future."
                              : "Posts can be scheduled up to 90 days in advance."
                          );
                          return;
                        }
                        setScheduledAt(formatLocalDateTime(date));
                        setSchedulePickerOpen(false);
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Inline Live Upload Progress Bar + Minimize (visible on both mobile & desktop while uploading) */}
              {loading && fgUploadTask && (
                <div className="shrink-0 px-4 py-3 border-t border-[var(--border)] bg-[var(--surface-2)]/85 backdrop-blur-md space-y-2 max-md:pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 className="size-4 animate-spin text-[var(--primary)] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-semibold text-[var(--foreground)] leading-tight truncate">
                          {fgUploadTask.status === "processing"
                            ? "Finishing up…"
                            : `Uploading… ${fgUploadTask.progress || 0}%`}
                        </p>
                        <p className="text-[10.5px] text-[var(--muted-foreground)] leading-tight truncate">
                          {fgUploadTask.status === "processing"
                            ? "Saving your post to Nova"
                            : "Original quality · you can minimize and keep browsing"}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleMinimizeUpload}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface)] hover:bg-[var(--surface-3)] border border-[var(--border)] hover:border-[var(--primary)]/40 text-[11.5px] font-semibold text-[var(--foreground)] shrink-0 active:scale-95 transition-all cursor-pointer"
                    >
                      <Minimize2 className="size-3.5 text-[var(--primary)]" />
                      <span>Minimize</span>
                    </button>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[var(--surface-3)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-200 ease-out bg-grad-btn ${
                        fgUploadTask.status === "processing" ? "animate-pulse" : ""
                      }`}
                      style={{
                        width: `${
                          fgUploadTask.status === "processing"
                            ? 100
                            : fgUploadTask.progress || 2
                        }%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Sticky Footer Bar (Desktop only; mobile has sticky Share button in top header) */}
              <div className="hidden md:flex p-3.5 border-t border-[var(--border)] bg-[var(--surface)] items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                >
                  {loading ? "Minimize" : "Cancel"}
                </button>
                <button
                  type="button"
                  onClick={createPostHandler}
                  disabled={loading || files.length === 0}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-grad-btn text-white text-xs font-semibold shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                >
                  {loading ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      <span className="tabular-nums">
                        {fgUploadTask?.status === "processing"
                          ? "Finishing up…"
                          : `Uploading ${fgUploadTask?.progress || 0}%`}
                      </span>
                    </>
                  ) : (
                    <span>
                      {scheduleEnabled
                        ? "Schedule Post"
                        : files.length > 1
                        ? `Share Carousel (${files.length})`
                        : "Share Post"}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ═════════ TAG PEOPLE SEARCH MODAL ═════════ */}
      <Dialog open={tagModalOpen} onOpenChange={setTagModalOpen}>
        <DialogContent className="max-w-sm sm:max-w-md p-4 rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-[var(--foreground)]">
              <AnimatedIcon icon={TagIcon} size={16} className="text-pink-400" />
              <span>Tag People</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--muted-foreground)]">
              Search for friends and creators to tag them in this photo
            </DialogDescription>
          </DialogHeader>

          {/* Search Input */}
          <div className="relative my-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
            <input
              type="text"
              value={tagSearchQuery}
              onChange={(e) => setTagSearchQuery(e.target.value)}
              placeholder="Search by username or name..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none focus:border-[var(--primary)] transition-colors"
              autoFocus
            />
            {tagSearchQuery && (
              <button
                type="button"
                onClick={() => setTagSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* User list */}
          <div className="max-h-60 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
            {searchingUsers ? (
              <div className="py-6 flex items-center justify-center text-xs text-[var(--muted-foreground)] gap-2">
                <Loader2 className="size-4 animate-spin text-[var(--primary)]" />
                <span>Searching users...</span>
              </div>
            ) : (tagSearchQuery.trim().length >= 2 ? userSearchResults : suggestedUsers).length > 0 ? (
              (tagSearchQuery.trim().length >= 2 ? userSearchResults : suggestedUsers).map((u) => {
                const isAlreadyTagged = taggedUsers.some(
                  (t) => (t.user._id || t.user) === u._id && t.mediaIndex === activeIdx
                );
                return (
                  <div
                    key={u._id}
                    onClick={() => handleAddTag(u)}
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-[var(--surface-2)] transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="size-9 border border-[var(--border)]">
                        <AvatarImage src={u.profilePicture} />
                        <AvatarFallback className="text-xs font-semibold">
                          {getDisplayName(u, "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                          {getDisplayName(u, "Unknown")}
                        </p>
                        <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                          @{u.username}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isAlreadyTagged}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                        isAlreadyTagged
                          ? "bg-white/10 text-[var(--muted-foreground)] cursor-not-allowed"
                          : "bg-grad-btn text-white shadow-sm hover:scale-105 active:scale-95 cursor-pointer"
                      }`}
                    >
                      {isAlreadyTagged ? "Tagged" : "Tag"}
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                {tagSearchQuery.trim().length >= 2
                  ? "No users found"
                  : "Type at least 2 characters to search"}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ═════════ COLLABORATOR / CO-AUTHOR SEARCH MODAL ("is with") ═════════ */}
      <Dialog open={collabModalOpen} onOpenChange={setCollabModalOpen}>
        <DialogContent className="max-w-sm sm:max-w-md p-4 rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-[var(--foreground)]">
              <Users size={18} className="text-purple-400" />
              <span>Invite Collaborator (is with)</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--muted-foreground)]">
              Select a friend to co-author this post. Only mutual followers can collaborate. The post will appear on both profiles with dual credits.
            </DialogDescription>
          </DialogHeader>

          {/* Search Input */}
          <div className="relative my-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)]" />
            <input
              type="text"
              value={collabSearchQuery}
              onChange={(e) => setCollabSearchQuery(e.target.value)}
              placeholder="Search mutual followers..."
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none focus:border-[var(--primary)] transition-colors"
              autoFocus
            />
            {collabSearchQuery && (
              <button
                type="button"
                onClick={() => setCollabSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 size-4 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* User list */}
          <div className="max-h-60 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
            {searchingCollab ? (
              <div className="py-6 flex items-center justify-center text-xs text-[var(--muted-foreground)] gap-2">
                <Loader2 className="size-4 animate-spin text-[var(--primary)]" />
                <span>Searching mutual followers...</span>
              </div>
            ) : (collabSearchQuery.trim().length >= 2 ? collabSearchResults : collabSuggestedUsers).length > 0 ? (
              (collabSearchQuery.trim().length >= 2 ? collabSearchResults : collabSuggestedUsers).map((u) => {
                const isAlreadyCollab = collaborators.some(
                  (c) => (c._id || c) === u._id
                );
                return (
                  <div
                    key={u._id}
                    onClick={() => handleAddCollaborator(u)}
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-[var(--surface-2)] transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="size-9 border border-[var(--border)]">
                        <AvatarImage src={u.profilePicture} />
                        <AvatarFallback className="text-xs font-semibold">
                          {getDisplayName(u, "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                          {getDisplayName(u, "Unknown")}
                        </p>
                        <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                          @{u.username}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isAlreadyCollab}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                        isAlreadyCollab
                          ? "bg-white/10 text-[var(--muted-foreground)] cursor-not-allowed"
                          : "bg-grad-btn text-white shadow-sm hover:scale-105 active:scale-95 cursor-pointer"
                      }`}
                    >
                      {isAlreadyCollab ? "Added" : "Invite"}
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                {collabSearchQuery.trim().length >= 2
                  ? "No mutual followers found matching your search"
                  : "Only friends who follow you and you follow back can be invited"}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ══════════════ IN-APP PHOTO EDITOR (FILTERS / ADJUST / CROP) ══════════════ */}
      {editorOpen && Boolean(currentMedia && !currentMedia.isVideo) && (
        <Suspense fallback={null}>
          <PhotoEditorModal
            isOpen
            onClose={() => setEditorOpen(false)}
            imageUrl={currentMedia?.originalUrl || currentMedia?.url}
            fileName={currentMedia?.name || "photo.jpg"}
            initialEdit={currentMedia?.editSettings || null}
            onApply={handleApplyPhotoEdit}
          />
        </Suspense>
      )}
    </>
  );
};

export default CreatePost;
