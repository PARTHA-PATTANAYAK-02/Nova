import React, { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useLocation } from "react-router-dom";
import {
  User,
  Shield,
  Lock,
  MessageCircle,
  Bell,
  Palette,
  QrCode,
  Activity,
  Trash2,
  Camera,
  Save,
  Loader2,
  Check,
  AlertTriangle,
  ExternalLink,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Sparkles,
  RefreshCw,
  LogOut,
  Info,
  Clock,
  Heart,
  Bookmark,
  Share2,
  Laptop,
  Smartphone,
  ShieldCheck,
  Calendar,
  Globe,
  MapPin,
  Pencil,
  ImagePlus,
  KeyRound,
  Instagram,
  Github,
  Twitter,
  Youtube,
  Linkedin,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Tag,
  UserX,
  Download,
  BellRing,
  Send,
} from "lucide-react";
import axios from "axios";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { setAuthUser } from "@/redux/authSlice";
import { setPosts, setSelectedPost } from "@/redux/postSlice";
import { apiUrl } from "@/lib/api";
import { getDisplayName, getErrorMessage, getProfileCompletion } from "@/lib/utils";
import { isSoundEnabled, setSoundEnabled, playMessageSound } from "@/lib/sound";
import {
  disablePushNotifications,
  enablePushNotifications,
  fetchPushStatus,
  isIosDevice,
  isStandaloneApp,
  sendTestPushNotification,
} from "@/lib/pushNotifications";
import {
  applyPwaUpdate,
  canPromptInstall,
  getPwaUpdateSnapshot,
  subscribePwaInstallChange,
  subscribePwaUpdate,
  triggerInstallPrompt,
} from "@/components/common/PwaManager";
import { useTheme } from "@/hooks/useTheme";
import PasswordResetForm from "@/components/auth/PasswordResetForm";
import NovaQRCodeModal from "@/components/common/NovaQRCodeModal";
import {
  UserIcon,
  LockIcon,
  ShieldIcon,
  MessageCircleIcon,
  BellRingIcon,
  PaletteIcon,
  QrCodeIcon,
  ActivityIcon,
  Trash2Icon,
  LogOutIcon,
  TagIcon,
  DownloadIcon,
} from "@animateicons/react/lucide";

const TABS = [
  { id: "profile", label: "Profile Info", icon: UserIcon, desc: "Personal identity & details" },
  { id: "security", label: "Account & Security", icon: LockIcon, desc: "Password & sessions" },
  { id: "privacy", label: "Privacy & Safety", icon: ShieldIcon, desc: "Visibility & account controls" },
  { id: "tags", label: "Tagged Posts", icon: TagIcon, desc: "Review & manage tags on posts" },
  { id: "chat", label: "Chat & Messaging", icon: MessageCircleIcon, desc: "DMs, receipts & audio" },
  { id: "notifications", label: "Notifications", icon: BellRingIcon, desc: "Alert preferences" },
  { id: "appearance", label: "Appearance & Theme", icon: PaletteIcon, desc: "Display & media quality" },
  { id: "qrcode", label: "Nova QR Code", icon: QrCodeIcon, desc: "Share your profile card" },
  { id: "activity", label: "Your Activity", icon: ActivityIcon, desc: "Time spent & insights" },
  { id: "install", label: "Install App", icon: DownloadIcon, desc: "Get Nova on mobile & desktop" },
  { id: "account", label: "Account & About", icon: Trash2Icon, desc: "Data cache, about & danger" },
];

const detectDevice = () => {
  if (typeof window === "undefined" || !navigator?.userAgent) {
    return { os: "Desktop Device", browser: "Web Browser", isMobile: false };
  }
  const ua = navigator.userAgent;
  let os = "Desktop PC";
  if (/Windows NT 10.0/i.test(ua)) os = "Windows 11 / 10 PC";
  else if (/Windows/i.test(ua)) os = "Windows PC";
  else if (/Macintosh|Mac OS X/i.test(ua)) os = "macOS";
  else if (/Android/i.test(ua)) os = "Android Device";
  else if (/iPhone/i.test(ua)) os = "Apple iPhone";
  else if (/iPad/i.test(ua)) os = "Apple iPad";
  else if (/Linux/i.test(ua)) os = "Linux PC";

  let browser = "Web Browser";
  if (/Chrome/i.test(ua) && !/Edg|OPR/i.test(ua)) browser = "Google Chrome";
  else if (/Edg/i.test(ua)) browser = "Microsoft Edge";
  else if (/Firefox/i.test(ua)) browser = "Mozilla Firefox";
  else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = "Apple Safari";
  else if (/OPR|Opera/i.test(ua)) browser = "Opera";

  const isMobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  return { os, browser, isMobile };
};

const SettingsPage = () => {
  const { user } = useSelector((store) => store.auth);
  const profileComp = getProfileCompletion(user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const routerLocation = useLocation();

  const tabIconRefs = useRef({});
  const logoutIconRef = useRef(null);

  // Auto-animate Profile Info tab icon when profile is incomplete
  useEffect(() => {
    if (!profileComp.isComplete) {
      const timer = setTimeout(() => {
        tabIconRefs.current["profile"]?.startAnimation?.();
      }, 1000);
      const interval = setInterval(() => {
        tabIconRefs.current["profile"]?.startAnimation?.();
      }, 15000);
      return () => {
        clearTimeout(timer);
        clearInterval(interval);
      };
    }
  }, [profileComp.isComplete]);
  const {
    dark,
    setTheme,
    setDarkShade,
    setLightShade,
    activeShade,
    accent,
    setAccent,
    shadesDark,
    shadesLight,
    accents,
    accentsGradient,
    accentsSolid,
  } = useTheme();

  const [accentTab, setAccentTab] = useState("all");

  const currentDevice = detectDevice();

  // Active tab state synced with URL query (?tab=...) so Command Palette
  // and deep links work even when already on /settings.
  const [activeTab, setActiveTab] = useState(() => {
    const searchParams = new URLSearchParams(window.location.search);
    return searchParams.get("tab") || routerLocation.state?.tab || "profile";
  });

  useEffect(() => {
    const searchParams = new URLSearchParams(routerLocation.search);
    const tabParam = searchParams.get("tab") || routerLocation.state?.tab;
    if (tabParam && TABS.some((t) => t.id === tabParam)) {
      setActiveTab(tabParam);
    }
  }, [routerLocation.search, routerLocation.state?.tab]);

  /* ═══════════════════════════════════════════════
     TAB: TAGGED POSTS
     ═══════════════════════════════════════════════ */
  const [taggedPosts, setTaggedPosts] = useState([]);
  const [loadingTaggedPosts, setLoadingTaggedPosts] = useState(false);
  const [untaggingId, setUntaggingId] = useState(null);
  const [untagConfirmModal, setUntagConfirmModal] = useState({ open: false, post: null });

  useEffect(() => {
    if (activeTab === "tags") {
      setLoadingTaggedPosts(true);
      axios
        .get(apiUrl("/api/v1/post/tagged/me"), { withCredentials: true })
        .then((res) => {
          if (res.data?.success) {
            setTaggedPosts(res.data.posts || []);
          }
        })
        .catch((err) => {
          toast.error(getErrorMessage(err, "Unable to load tagged posts"));
        })
        .finally(() => {
          setLoadingTaggedPosts(false);
        });
    }
  }, [activeTab]);

  const handleRemoveTag = async (postId) => {
    if (!postId || untaggingId) return;
    setUntaggingId(postId);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/post/${postId}/untag`),
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        setTaggedPosts((prev) => prev.filter((p) => p._id !== postId));
        toast.success("Tag removed from post successfully");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to remove tag from post"));
    } finally {
      setUntaggingId(null);
      setUntagConfirmModal({ open: false, post: null });
    }
  };

  /* ═══════════════════════════════════════════════
     TAB 1: PROFILE INFO & UNLOCK LOGIC
     ═══════════════════════════════════════════════ */
  const imageRef = useRef(null);
  const coverRef = useRef(null);

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockLoading, setUnlockLoading] = useState(false);
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);

  const [profileLoading, setProfileLoading] = useState(false);
  const [profileInput, setProfileInput] = useState({
    username: user?.username || "",
    fullName: user?.fullName || "",
    bio: user?.bio || "",
    gender: user?.gender || "male",
    dateOfBirth: user?.dateOfBirth ? new Date(user.dateOfBirth).toISOString().split("T")[0] : "",
    country: user?.country || "",
    website: user?.website || "",
    profilePhoto: null,
    coverPhoto: null,
    socialLinks: {
      instagram: user?.socialLinks?.instagram || "",
      github: user?.socialLinks?.github || "",
      twitter: user?.socialLinks?.twitter || "",
      youtube: user?.socialLinks?.youtube || "",
      linkedin: user?.socialLinks?.linkedin || "",
    },
    featuredSocialPlatforms: user?.featuredSocialPlatforms || [],
  });
  const [photoPreview, setPhotoPreview] = useState(user?.profilePicture || "");
  const [coverPreview, setCoverPreview] = useState(user?.coverPicture || "");

  // Real-time username availability state
  const [usernameCheckState, setUsernameCheckState] = useState("idle"); // "idle" | "checking" | "available" | "taken" | "current" | "invalid"
  const [usernameFeedback, setUsernameFeedback] = useState("");

  useEffect(() => {
    const raw = profileInput.username?.trim();
    if (!raw) {
      setUsernameCheckState("idle");
      setUsernameFeedback("");
      return;
    }
    const normalized = raw.toLowerCase();
    if (normalized === user?.username?.toLowerCase()) {
      setUsernameCheckState("current");
      setUsernameFeedback("This is your current username");
      return;
    }
    if (normalized.length < 3 || normalized.length > 30) {
      setUsernameCheckState("invalid");
      setUsernameFeedback("Username must be 3–30 characters");
      return;
    }
    if (!/^[a-zA-Z0-9._]+$/.test(normalized)) {
      setUsernameCheckState("invalid");
      setUsernameFeedback("Only letters, numbers, dots, and underscores allowed");
      return;
    }

    setUsernameCheckState("checking");
    setUsernameFeedback("Checking availability...");

    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(apiUrl("/api/v1/user/username/availability"), {
          params: { username: normalized },
          withCredentials: true,
        });
        if (res.data?.available) {
          setUsernameCheckState("available");
          setUsernameFeedback("Username is available!");
        } else {
          setUsernameCheckState("taken");
          setUsernameFeedback("Username is already taken");
        }
      } catch {
        setUsernameCheckState("idle");
        setUsernameFeedback("");
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [profileInput.username, user?.username]);

  useEffect(() => {
    if (user) {
      setProfileInput({
        username: user?.username || "",
        fullName: user?.fullName || "",
        bio: user?.bio || "",
        gender: user?.gender || "male",
        dateOfBirth: user?.dateOfBirth ? new Date(user.dateOfBirth).toISOString().split("T")[0] : "",
        country: user?.country || "",
        website: user?.website || "",
        profilePhoto: null,
        coverPhoto: null,
        socialLinks: {
          instagram: user?.socialLinks?.instagram || "",
          github: user?.socialLinks?.github || "",
          twitter: user?.socialLinks?.twitter || "",
          youtube: user?.socialLinks?.youtube || "",
          linkedin: user?.socialLinks?.linkedin || "",
        },
        featuredSocialPlatforms: user?.featuredSocialPlatforms || [],
      });
      setPhotoPreview(user?.profilePicture || "");
      setCoverPreview(user?.coverPicture || "");
    }
  }, [user]);

  const handleProfilePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = "";
    if (!file) return;
    const mime = (file.type || "").toLowerCase();
    const name = (file.name || "").toLowerCase();
    const ext = name.includes(".") ? name.substring(name.lastIndexOf(".")).toLowerCase() : "";
    const allowedExts = [".jpg", ".jpeg", ".png", ".webp"];
    const allowedMimes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (mime === "image/gif" || ext === ".gif" || !allowedExts.includes(ext) || !allowedMimes.includes(mime)) {
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Photo must be smaller than 5 MB.");
      return;
    }
    setProfileInput((prev) => ({ ...prev, profilePhoto: file }));
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleCoverPhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = "";
    if (!file) return;
    const mime = (file.type || "").toLowerCase();
    const name = (file.name || "").toLowerCase();
    const ext = name.includes(".") ? name.substring(name.lastIndexOf(".")).toLowerCase() : "";
    const allowedExts = [".jpg", ".jpeg", ".png", ".webp"];
    const allowedMimes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (mime === "image/gif" || ext === ".gif" || !allowedExts.includes(ext) || !allowedMimes.includes(mime)) {
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Cover image must be smaller than 5 MB.");
      return;
    }
    setProfileInput((prev) => ({ ...prev, coverPhoto: file }));
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleVerifyPasswordToEdit = async (e) => {
    e.preventDefault();
    if (!unlockPassword.trim()) {
      toast.error("Please enter your password.");
      return;
    }
    try {
      setUnlockLoading(true);
      const res = await axios.post(
        apiUrl("/api/v1/user/verify-password"),
        { password: unlockPassword },
        { withCredentials: true }
      );
      if (res.data.success) {
        setIsEditingProfile(true);
        setUnlockModalOpen(false);
        setUnlockPassword("");
        toast.success("Profile unlocked! You can now edit your details.");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Incorrect password. Please try again."));
    } finally {
      setUnlockLoading(false);
    }
  };

  const toggleFeaturedPlatform = (platform) => {
    setProfileInput((prev) => {
      const current = prev.featuredSocialPlatforms || [];
      if (current.includes(platform)) {
        return {
          ...prev,
          featuredSocialPlatforms: current.filter((p) => p !== platform),
        };
      }
      if (current.length >= 2) {
        toast.info("You can choose up to 2 social links to feature on your profile.");
        return prev;
      }
      return {
        ...prev,
        featuredSocialPlatforms: [...current, platform],
      };
    });
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (usernameCheckState === "taken") {
      toast.error("That username is already taken. Please choose another username.");
      return;
    }
    if (usernameCheckState === "checking") {
      toast.info("Please wait while username availability is being checked.");
      return;
    }
    if (usernameCheckState === "invalid") {
      toast.error(usernameFeedback || "Please enter a valid username.");
      return;
    }

    setProfileLoading(true);
    const formData = new FormData();
    formData.append("username", profileInput.username);
    formData.append("fullName", profileInput.fullName);
    formData.append("bio", profileInput.bio);
    formData.append("gender", profileInput.gender);
    if (profileInput.dateOfBirth) formData.append("dateOfBirth", profileInput.dateOfBirth);
    if (profileInput.country) formData.append("country", profileInput.country);
    formData.append("website", profileInput.website);
    formData.append("socialLinks", JSON.stringify(profileInput.socialLinks));
    formData.append("featuredSocialPlatforms", JSON.stringify(profileInput.featuredSocialPlatforms));
    if (profileInput.profilePhoto) {
      formData.append("profilePhoto", profileInput.profilePhoto);
    }
    if (profileInput.coverPhoto) {
      formData.append("coverPhoto", profileInput.coverPhoto);
    }

    try {
      const res = await axios.post(apiUrl("/api/v1/user/profile/edit"), formData, {
        withCredentials: true,
      });
      if (res.data.success) {
        dispatch(setAuthUser({ ...user, ...res.data.user }));
        setIsEditingProfile(false);
        toast.success("Profile info updated successfully!");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update profile"));
    } finally {
      setProfileLoading(false);
    }
  };

  /* ═══════════════════════════════════════════════
     TAB 3: PRIVACY & SAFETY STATE
     ═══════════════════════════════════════════════ */
  const [isPrivate, setIsPrivate] = useState(!!user?.isPrivate);
  const [showLastSeen, setShowLastSeen] = useState(user?.showLastSeen !== false);
  const [whoCanMessage, setWhoCanMessage] = useState(user?.whoCanMessage || "everyone");
  const [taggingPrivacy, setTaggingPrivacy] = useState(user?.taggingPrivacy || "everyone");
  const [privacySaving, setPrivacySaving] = useState(false);

  const handleSavePrivacy = async () => {
    setPrivacySaving(true);
    try {
      const formData = new FormData();
      formData.append("isPrivate", isPrivate ? "true" : "false");
      formData.append("showLastSeen", showLastSeen ? "true" : "false");
      formData.append("whoCanMessage", whoCanMessage);
      formData.append("taggingPrivacy", taggingPrivacy);

      const res = await axios.post(apiUrl("/api/v1/user/profile/edit"), formData, {
        withCredentials: true,
      });
      if (res.data.success) {
        dispatch(setAuthUser({ ...user, ...res.data.user }));
        toast.success("Privacy preferences saved!");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save privacy settings"));
    } finally {
      setPrivacySaving(false);
    }
  };

  /* ═══════════════════════════════════════════════
     TAB 4: CHAT & SOUNDS STATE
     ═══════════════════════════════════════════════ */
  const [soundEnabled, setSoundEnabledState] = useState(isSoundEnabled());
  const [readReceipts, setReadReceipts] = useState(() => {
    return localStorage.getItem("nova_read_receipts") !== "false";
  });

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabledState(next);
    setSoundEnabled(next);
    if (next) playMessageSound();
    toast.success(next ? "In-app sounds enabled" : "In-app sounds muted");
  };

  const toggleReadReceipts = () => {
    const next = !readReceipts;
    setReadReceipts(next);
    localStorage.setItem("nova_read_receipts", next ? "true" : "false");
    toast.success(next ? "Read receipts (Blue ticks) enabled" : "Read receipts hidden");
  };

  /* ═══════════════════════════════════════════════
     TAB 5: NOTIFICATIONS PREFERENCES
     ═══════════════════════════════════════════════ */
  const [notifMessages, setNotifMessages] = useState(() => localStorage.getItem("nova_notif_messages") !== "false");
  const [notifLikes, setNotifLikes] = useState(() => localStorage.getItem("nova_notif_likes") !== "false");
  const [notifComments, setNotifComments] = useState(() => localStorage.getItem("nova_notif_comments") !== "false");
  const [notifReposts, setNotifReposts] = useState(() => localStorage.getItem("nova_notif_reposts") !== "false");
  const [notifFollows, setNotifFollows] = useState(() => localStorage.getItem("nova_notif_follows") !== "false");

  // Background Web Push & PWA install state
  const [pushState, setPushState] = useState({
    loading: false,
    supported: true,
    configured: false,
    permission: "default",
    subscribed: false,
    subscribedCount: 0,
  });
  const [pushBusy, setPushBusy] = useState(false);
  const [testPushBusy, setTestPushBusy] = useState(false);
  const [prefLists, setPrefLists] = useState({
    loading: false,
    notifyFromUsers: [],
    pulseMutedUsers: [],
  });
  const [prefListBusyId, setPrefListBusyId] = useState("");
  const [pwaInstalled, setPwaInstalled] = useState(() => isStandaloneApp());
  const [pwaInstallReady, setPwaInstallReady] = useState(() => canPromptInstall());
  const pwaUpdateAvailable = useSyncExternalStore(
    subscribePwaUpdate,
    getPwaUpdateSnapshot,
  );

  useEffect(() => {
    const unsubscribe = subscribePwaInstallChange(() => {
      setPwaInstallReady(canPromptInstall());
      setPwaInstalled(isStandaloneApp());
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (activeTab !== "notifications") return;
    let active = true;
    setPushState((prev) => ({ ...prev, loading: true }));
    fetchPushStatus()
      .then((status) => {
        if (active) setPushState({ ...status, loading: false });
      })
      .catch(() => {
        if (active) setPushState((prev) => ({ ...prev, loading: false }));
      });

    setPrefLists((prev) => ({ ...prev, loading: true }));
    axios
      .get(apiUrl("/api/v1/user/preferences/lists"), { withCredentials: true })
      .then((res) => {
        if (active && res.data?.success) {
          setPrefLists({
            loading: false,
            notifyFromUsers: res.data.notifyFromUsers || [],
            pulseMutedUsers: res.data.pulseMutedUsers || [],
          });
        }
      })
      .catch(() => {
        if (active) setPrefLists((prev) => ({ ...prev, loading: false }));
      });

    return () => {
      active = false;
    };
  }, [activeTab]);

  const handleTurnOffCreatorBell = async (targetUser) => {
    if (!targetUser?._id || prefListBusyId) return;
    setPrefListBusyId(`bell-${targetUser._id}`);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/user/notify/${targetUser._id}`),
        {},
        { withCredentials: true },
      );
      if (res.data?.success) {
        setPrefLists((prev) => ({
          ...prev,
          notifyFromUsers: prev.notifyFromUsers.filter((u) => u._id !== targetUser._id),
        }));
        toast.success(`Alerts turned off for @${targetUser.username || "user"}`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to turn off alerts."));
    } finally {
      setPrefListBusyId("");
    }
  };

  const handleUnmutePulseUser = async (targetUser) => {
    if (!targetUser?._id || prefListBusyId) return;
    setPrefListBusyId(`mute-${targetUser._id}`);
    try {
      const res = await axios.post(
        apiUrl(`/api/v1/pulse/mute/${targetUser._id}`),
        {},
        { withCredentials: true },
      );
      if (res.data?.success) {
        setPrefLists((prev) => ({
          ...prev,
          pulseMutedUsers: prev.pulseMutedUsers.filter((u) => u._id !== targetUser._id),
        }));
        toast.success(`Unmuted @${targetUser.username || "user"} in Pulse`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to unmute user."));
    } finally {
      setPrefListBusyId("");
    }
  };

  const handleTogglePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (pushState.subscribed) {
        await disablePushNotifications();
        setPushState((prev) => ({
          ...prev,
          subscribed: false,
          subscribedCount: Math.max(0, prev.subscribedCount - 1),
        }));
        toast.success("Background push notifications turned off for this device.");
      } else {
        await enablePushNotifications();
        const fresh = await fetchPushStatus();
        setPushState({ ...fresh, loading: false });
        toast.success("Background push notifications enabled!");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, err?.message || "Unable to update push notifications."));
      const fresh = await fetchPushStatus().catch(() => null);
      if (fresh) setPushState({ ...fresh, loading: false });
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    if (testPushBusy) return;
    setTestPushBusy(true);
    try {
      const res = await sendTestPushNotification();
      toast.success(res?.message || "Test notification sent!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to send test notification."));
    } finally {
      setTestPushBusy(false);
    }
  };

  const handleInstallPwa = async () => {
    const outcome = await triggerInstallPrompt();
    if (outcome === "accepted") {
      setPwaInstalled(true);
      toast.success("Nova installed successfully!");
    } else if (outcome === "unavailable") {
      toast.info(
        isIosDevice()
          ? "On iPhone/iPad: tap Share in Safari and choose 'Add to Home Screen'."
          : "Open your browser menu and choose 'Install app' or 'Add to Home screen'.",
      );
    }
  };

  const saveNotifPref = (key, val, setter) => {
    setter(val);
    localStorage.setItem(key, val ? "true" : "false");
    window.dispatchEvent(
      new CustomEvent("nova:notif-pref-changed", { detail: { key, value: val } })
    );
    toast.success("Notification preference updated");
  };

  /* ═══════════════════════════════════════════════
     TAB 6: APPEARANCE & MEDIA QUALITY
     ═══════════════════════════════════════════════ */
  const [highQualityUpload, setHighQualityUpload] = useState(() => {
    return localStorage.getItem("nova_high_quality_upload") !== "false";
  });

  const toggleHighQuality = () => {
    const next = !highQualityUpload;
    setHighQualityUpload(next);
    localStorage.setItem("nova_high_quality_upload", next ? "true" : "false");
    toast.success(next ? "Uploading in Full Resolution HD" : "Data Saver compression enabled");
  };

  /* ═══════════════════════════════════════════════
     TAB 7: QR CODE STATE
     ═══════════════════════════════════════════════ */
  const [qrModalOpen, setQrModalOpen] = useState(false);

  /* ═══════════════════════════════════════════════
     TAB 2: SECURITY MODALS & REAL ACTIVE SESSIONS
     ═══════════════════════════════════════════════ */
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState(null);
  const [logoutOthersModalOpen, setLogoutOthersModalOpen] = useState(false);
  const [logoutOthersPassword, setLogoutOthersPassword] = useState("");
  const [logoutOthersLoading, setLogoutOthersLoading] = useState(false);
  const [showLogoutPassword, setShowLogoutPassword] = useState(false);

  const loadActiveSessions = async () => {
    setSessionsLoading(true);
    try {
      const res = await axios.get(apiUrl("/api/v1/user/sessions"), {
        withCredentials: true,
      });
      if (res.data?.success) {
        setSessions(res.data.sessions || []);
      }
    } catch {
      // Keep previous list if transient network issue
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "security") {
      loadActiveSessions();
    }
  }, [activeTab]);

  const formatLastActive = (iso) => {
    if (!iso) return "Active recently";
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 5) return "Active now";
    if (mins < 60) return `Active ${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `Active ${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `Active ${days}d ago`;
  };

  const handleRevokeSession = async (sessionId) => {
    if (!sessionId || revokingSessionId) return;
    setRevokingSessionId(sessionId);
    try {
      const res = await axios.delete(apiUrl(`/api/v1/user/sessions/${sessionId}`), {
        withCredentials: true,
      });
      if (res.data?.success) {
        setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
        toast.success(res.data.message || "Device signed out!");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to sign out that device."));
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleLogoutOtherSessions = async (e) => {
    e.preventDefault();
    if (!logoutOthersPassword.trim()) {
      toast.error("Please enter your password to confirm");
      return;
    }
    setLogoutOthersLoading(true);
    try {
      const res = await axios.post(
        apiUrl("/api/v1/user/sessions/logout-others"),
        { password: logoutOthersPassword },
        { withCredentials: true }
      );
      if (res.data?.success) {
        toast.success(res.data.message || "All other sessions have been logged out!");
        setLogoutOthersModalOpen(false);
        setLogoutOthersPassword("");
        loadActiveSessions();
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Incorrect password. Could not log out other sessions."));
    } finally {
      setLogoutOthersLoading(false);
    }
  };

  /* ═══════════════════════════════════════════════
     TAB 8: YOUR ACTIVITY (LOCAL TIME TRACKING)
     ═══════════════════════════════════════════════ */
  const [timeSpentMins, setTimeSpentMins] = useState(38);

  useEffect(() => {
    const stored = parseInt(localStorage.getItem("nova_session_minutes") || "35", 10);
    setTimeSpentMins(stored);
  }, []);

  /* ═══════════════════════════════════════════════
     LOGOUT MODAL & HANDLER
     ═══════════════════════════════════════════════ */
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    try {
      setLoggingOut(true);
      const res = await axios.get(apiUrl("/api/v1/user/logout"), {
        withCredentials: true,
      });
      if (res.data?.success) {
        dispatch(setAuthUser(null));
        dispatch(setSelectedPost(null));
        dispatch(setPosts([]));
        navigate("/login");
        toast.success(res.data.message || "Logged out successfully");
      }
    } catch (error) {
      toast.error(getErrorMessage(error, "Unable to log out. Please try again."));
    } finally {
      setLoggingOut(false);
      setLogoutModalOpen(false);
    }
  };

  /* ═══════════════════════════════════════════════
     TAB 9: ACCOUNT & DANGER MODAL
     ═══════════════════════════════════════════════ */
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handleClearSearchHistory = () => {
    localStorage.removeItem("nova_recent_searches");
    toast.success("Search history cleared!");
  };

  const handleClearCache = () => {
    sessionStorage.clear();
    toast.success("Application temporary cache refreshed!");
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (!deletePassword.trim()) {
      toast.error("Please enter your password to confirm");
      return;
    }

    setDeletingAccount(true);
    try {
      const res = await axios.delete(apiUrl("/api/v1/user/account"), {
        data: { password: deletePassword },
        withCredentials: true,
      });
      if (res.data.success) {
        dispatch(setAuthUser(null));
        dispatch(setSelectedPost(null));
        dispatch(setPosts([]));
        toast.success("Account deleted successfully.");
        navigate("/login", { replace: true });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete account. Incorrect password?"));
    } finally {
      setDeletingAccount(false);
    }
  };

  const profileUrl = typeof window !== "undefined"
    ? `${window.location.origin}/profile/${user?.username || user?._id}`
    : "";

  return (
    <div className="min-h-dvh pb-24 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto pt-4 select-none">
      {/* ═══════════ TOP HEADER ═══════════ */}
      <div className="flex items-center justify-between mb-6 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <Shield className="size-4" />
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              Nova Control Center
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[var(--foreground)]">
            Settings & Preferences
          </h1>
          <p className="text-xs sm:text-sm text-[var(--muted-foreground)]">
            Manage your account security, privacy controls, alerts, and display.
          </p>
        </div>

        <button
          onClick={() => navigate(`/profile/${user?.username || user?._id}`)}
          className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold text-[var(--foreground)] border border-[var(--border)] transition-all active:scale-95"
        >
          View Public Profile
          <ExternalLink className="size-3.5" />
        </button>
      </div>

      {/* ═══════════ MAIN CONTENT GRID ═══════════ */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* ─── LEFT: TABS SIDEBAR ─── */}
        <div className="md:col-span-4 space-y-1">
          {/* Mobile horizontal scroller */}
          <div className="flex md:hidden overflow-x-auto gap-2 pb-3 mb-2 scroll-hide">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const isIncomplete =
                (tab.id === "profile" && !profileComp.isComplete) ||
                (tab.id === "install" && pwaInstalled && pwaUpdateAvailable);
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  onMouseEnter={() => tabIconRefs.current[tab.id]?.startAnimation?.()}
                  onMouseLeave={() => tabIconRefs.current[tab.id]?.stopAnimation?.()}
                  className={`
                    shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all relative
                    ${
                      isActive
                        ? "bg-primary text-primary-foreground shadow-md shadow-primary/25"
                        : "bg-[var(--surface-2)] text-[var(--muted-foreground)] border border-[var(--border)]"
                    }
                  `}
                >
                  <Icon
                    ref={(el) => {
                      if (!tabIconRefs.current) tabIconRefs.current = {};
                      tabIconRefs.current[tab.id] = el;
                    }}
                    size={15}
                  />
                  <span>{tab.label}</span>
                  {isIncomplete && (
                    <span className="size-2 rounded-full bg-rose-500 animate-pulse ml-0.5" />
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setLogoutModalOpen(true)}
              className="shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-500/15 text-red-400 border border-red-500/30 transition-all cursor-pointer"
            >
              <LogOut className="size-3.5" />
              <span>Log Out</span>
            </button>
          </div>

          {/* Desktop vertical sidebar */}
          <div className="hidden md:flex flex-col gap-1.5 p-2 rounded-2xl bg-[var(--surface)]/95 border border-[var(--border)] shadow-lg shadow-black/10">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const isIncomplete =
                (tab.id === "profile" && !profileComp.isComplete) ||
                (tab.id === "install" && pwaInstalled && pwaUpdateAvailable);
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  onMouseEnter={() => tabIconRefs.current[tab.id]?.startAnimation?.()}
                  onMouseLeave={() => tabIconRefs.current[tab.id]?.stopAnimation?.()}
                  className={`
                    w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-all duration-200 group cursor-pointer
                    ${
                      isActive
                        ? "bg-primary text-primary-foreground font-semibold shadow-md shadow-primary/20"
                        : "text-[var(--foreground)]/80 hover:text-[var(--foreground)] hover:bg-[var(--surface-2)]"
                    }
                  `}
                >
                  <span
                    className={`
                      p-2 rounded-lg transition-colors relative flex items-center justify-center shrink-0
                      ${isActive ? "bg-white/20 text-white" : "bg-[var(--surface-2)] text-[var(--muted-foreground)] group-hover:text-primary"}
                    `}
                  >
                    <Icon
                      ref={(el) => {
                        if (!tabIconRefs.current) tabIconRefs.current = {};
                        tabIconRefs.current[tab.id] = el;
                      }}
                      size={17}
                    />
                    {isIncomplete && (
                      <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-rose-500 ring-2 ring-[var(--surface)] animate-pulse" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-xs sm:text-sm font-semibold truncate leading-tight">
                        {tab.label}
                      </p>
                      {isIncomplete && (
                        <span className="size-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                      )}
                    </div>
                    <p
                      className={`text-[10px] truncate ${
                        isActive ? "text-white/80" : "text-[var(--muted-foreground)]"
                      }`}
                    >
                      {tab.desc}
                    </p>
                  </div>
                </button>
              );
            })}

            <div className="my-1 h-px bg-[var(--border)]/60" />

            <button
              type="button"
              onClick={() => setLogoutModalOpen(true)}
              onMouseEnter={() => logoutIconRef.current?.startAnimation?.()}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all duration-200 group cursor-pointer"
            >
              <span className="p-2 rounded-lg bg-red-500/15 text-red-400 group-hover:scale-110 transition-transform flex items-center justify-center shrink-0">
                <LogOutIcon ref={logoutIconRef} size={17} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-xs sm:text-sm font-semibold truncate leading-tight">
                  Log Out
                </p>
                <p className="text-[10px] text-red-300/70 truncate">
                  Sign out of your account
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* ─── RIGHT: TAB CONTENT PANEL ─── */}
        <div className="md:col-span-8 rounded-3xl bg-[var(--surface)]/95 border border-[var(--border)] p-5 sm:p-7 shadow-xl shadow-black/15">
          {/* ═══════════ 1. PROFILE INFO ═══════════ */}
          {activeTab === "profile" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                    <User className="size-5 text-[var(--primary)]" />
                    Profile Info
                  </h2>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Overview of your identity, profile photos, contact links, and account details.
                  </p>
                </div>
                {!isEditingProfile ? (
                  <button
                    type="button"
                    onClick={() => setUnlockModalOpen(true)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:brightness-110 active:scale-95 transition-all shadow-md shadow-primary/20 shrink-0 self-start sm:self-auto cursor-pointer"
                  >
                    <Lock className="size-3.5" />
                    <span>Edit Profile Info</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="px-3.5 py-1.5 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--foreground)] text-xs font-semibold transition-colors shrink-0 self-start sm:self-auto cursor-pointer"
                  >
                    Back to Overview
                  </button>
                )}
              </div>

              {/* Profile Completion Nudge Banner */}
              {!profileComp.isComplete && (
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-primary/10 border border-amber-500/30 shadow-sm relative overflow-hidden select-none">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400">
                          <Sparkles className="size-4" />
                        </span>
                        <h3 className="text-sm font-bold text-[var(--foreground)]">
                          Complete Your Profile ({profileComp.percentage}%)
                        </h3>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                          {profileComp.doneCount}/{profileComp.totalCount} completed
                        </span>
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)] mt-1">
                        Add your missing details so other members can discover and connect with you.
                      </p>
                    </div>

                    {!isEditingProfile ? (
                      <button
                        type="button"
                        onClick={() => setUnlockModalOpen(true)}
                        className="px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:brightness-110 active:scale-95 transition-all shadow-md shadow-primary/25 shrink-0 self-start sm:self-auto cursor-pointer flex items-center gap-1.5"
                      >
                        <Pencil className="size-3" />
                        <span>Complete Info</span>
                      </button>
                    ) : null}
                  </div>

                  {/* Progress Bar */}
                  <div className="h-2 w-full bg-[var(--surface-3)]/90 rounded-full overflow-hidden mb-3">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 via-rose-400 to-primary rounded-full transition-all duration-500 shadow-sm"
                      style={{ width: `${profileComp.percentage}%` }}
                    />
                  </div>

                  {/* Checklist Pills */}
                  <div className="flex flex-wrap gap-2">
                    {profileComp.items.map((item) => (
                      <span
                        key={item.key}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          item.done
                            ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                            : "bg-[var(--surface-3)]/80 border-amber-500/30 text-amber-300"
                        }`}
                      >
                        {item.done ? (
                          <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <AlertCircle className="size-3.5 text-amber-400 shrink-0" />
                        )}
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {!isEditingProfile ? (
                /* ─── READ-ONLY PROFILE OVERVIEW (Summary Mode) ─── */
                <div className="space-y-5">
                  {/* Banner & Avatar Card */}
                  <div className="relative rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--surface-2)]/40 shadow-sm">
                    {/* Cover Banner */}
                    <div
                      className="h-32 sm:h-40 w-full bg-cover bg-center bg-gradient-to-r from-purple-900/40 via-indigo-900/30 to-slate-900/40 relative"
                      style={
                        user?.coverPicture
                          ? { backgroundImage: `url(${user.coverPicture})` }
                          : undefined
                      }
                    >
                      <div className="absolute inset-0 bg-black/25" />
                    </div>

                    {/* Avatar & Key details */}
                    <div className="px-5 pb-5 pt-0 relative flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14">
                      <div className="flex items-end gap-3.5">
                        <Avatar className="size-20 sm:size-24 border-4 border-[var(--surface)] shadow-xl ring-2 ring-primary/30">
                          <AvatarImage src={user?.profilePicture} className="object-cover" />
                          <AvatarFallback className="text-xl font-bold bg-primary/20 text-primary">
                            {getDisplayName(user, "U").charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="mb-1">
                          <h3 className="text-base sm:text-lg font-bold text-[var(--foreground)] leading-tight">
                            {user?.fullName || "Nova User"}
                          </h3>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            @{user?.username || "no_username"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-end">
                        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                          <ShieldCheck className="size-3" /> Active Account
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Details Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="p-3.5 rounded-xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1">
                      <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--muted-foreground)]">Email Address</p>
                      <p className="text-xs font-semibold text-[var(--foreground)]">{user?.email || "—"}</p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1">
                      <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--muted-foreground)]">Location / Country</p>
                      <p className="text-xs font-semibold text-[var(--foreground)] flex items-center gap-1">
                        <MapPin className="size-3 text-red-400 shrink-0" />
                        <span>{user?.country || "Not specified"}</span>
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1">
                      <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--muted-foreground)]">Birthday</p>
                      <p className="text-xs font-semibold text-[var(--foreground)] flex items-center gap-1">
                        <Calendar className="size-3 text-indigo-400 shrink-0" />
                        <span>{user?.dateOfBirth ? new Date(user.dateOfBirth).toLocaleDateString() : "Not specified"}</span>
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1">
                      <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--muted-foreground)]">Gender</p>
                      <p className="text-xs font-semibold text-[var(--foreground)] capitalize">{user?.gender || "Not specified"}</p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1 sm:col-span-2">
                      <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--muted-foreground)]">Bio</p>
                      <p className="text-xs text-[var(--foreground)] whitespace-pre-wrap leading-relaxed">{user?.bio || "No bio added yet."}</p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1 sm:col-span-2">
                      <p className="text-[10.5px] uppercase tracking-wider font-semibold text-[var(--muted-foreground)]">Website / Portfolio</p>
                      {user?.website ? (
                        <a
                          href={user.website.startsWith("http") ? user.website : `https://${user.website}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                        >
                          <ExternalLink className="size-3 shrink-0" />
                          <span>{user.website}</span>
                        </a>
                      ) : (
                        <p className="text-xs text-[var(--muted-foreground)]">No website linked</p>
                      )}
                    </div>
                  </div>

                  {/* Social Links Summary */}
                  <div className="p-4 rounded-xl bg-[var(--surface-2)]/40 border border-[var(--border)] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[var(--foreground)]">Connected Social Profiles</p>
                      <span className="text-[10px] text-[var(--muted-foreground)]">
                        {user?.featuredSocialPlatforms?.length || 0}/2 featured on profile
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {["instagram", "github", "twitter", "youtube", "linkedin"].map((platform) => {
                        const link = user?.socialLinks?.[platform];
                        const isFeatured = user?.featuredSocialPlatforms?.includes(platform);
                        if (!link) return null;
                        return (
                          <div
                            key={platform}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs ${
                              isFeatured
                                ? "bg-primary/10 border-primary/40 text-[var(--foreground)]"
                                : "bg-[var(--surface-3)] border-[var(--border)] text-[var(--muted-foreground)]"
                            }`}
                          >
                            {platform === "instagram" && <Instagram className="size-3.5 text-pink-400 shrink-0" />}
                            {platform === "github" && <Github className="size-3.5 text-zinc-300 shrink-0" />}
                            {platform === "twitter" && <Twitter className="size-3.5 text-cyan-400 shrink-0" />}
                            {platform === "youtube" && <Youtube className="size-3.5 text-red-500 shrink-0" />}
                            {platform === "linkedin" && <Linkedin className="size-3.5 text-blue-400 shrink-0" />}
                            <span className="capitalize font-semibold">{platform}</span>
                            {isFeatured && (
                              <span className="text-[9px] px-1 py-0.2 rounded bg-primary/20 text-primary font-bold">
                                Featured
                              </span>
                            )}
                          </div>
                        );
                      })}
                      {!user?.socialLinks?.instagram &&
                        !user?.socialLinks?.github &&
                        !user?.socialLinks?.twitter &&
                        !user?.socialLinks?.youtube &&
                        !user?.socialLinks?.linkedin && (
                          <p className="text-xs text-[var(--muted-foreground)]">No social accounts connected yet.</p>
                        )}
                    </div>
                  </div>

                  {/* Unlock Edit CTA Bar */}
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-primary/10 via-[var(--surface-2)] to-primary/5 border border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs sm:text-sm font-bold text-[var(--foreground)] flex items-center gap-1.5">
                        <Lock className="size-3.5 text-primary" /> Want to update these details?
                      </p>
                      <p className="text-[11px] text-[var(--muted-foreground)]">
                        To protect your account security, enter your password to edit your profile info.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUnlockModalOpen(true)}
                      className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:brightness-110 active:scale-95 transition-all shadow-md shadow-primary/20 shrink-0 self-start sm:self-auto cursor-pointer flex items-center gap-1.5"
                    >
                      <Pencil className="size-3.5" />
                      <span>Edit This</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* ─── EDITABLE FORM (Unlocked via Password) ─── */
                <form onSubmit={handleProfileSubmit} className="space-y-5">
                  {/* Photo & Banner Uploaders */}
                  <div className="p-4 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-[var(--foreground)]">Profile & Cover Imagery</p>
                      <span className="text-[10px] text-[var(--muted-foreground)]">JPG, PNG, WebP (Max 5 MB)</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Avatar preview & change */}
                      <div className="flex items-center gap-3.5 p-3 rounded-xl bg-[var(--surface-3)]/60 border border-[var(--border)]">
                        <div className="relative group shrink-0">
                          <Avatar className="size-14 border-2 border-primary/40 shadow-md">
                            <AvatarImage src={photoPreview} />
                            <AvatarFallback>
                              {getDisplayName(user, "U").charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <button
                            type="button"
                            onClick={() => imageRef.current?.click()}
                            className="absolute inset-0 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity cursor-pointer"
                          >
                            <Camera className="size-4" />
                          </button>
                        </div>
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs font-semibold truncate text-[var(--foreground)]">Avatar Photo</p>
                          <button
                            type="button"
                            onClick={() => imageRef.current?.click()}
                            className="px-2.5 py-1 rounded-lg bg-primary/15 text-primary text-[11px] font-semibold hover:bg-primary/25 transition-colors cursor-pointer"
                          >
                            Upload Photo
                          </button>
                          <input
                            ref={imageRef}
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp"
                            className="hidden"
                            onChange={handleProfilePhotoChange}
                          />
                        </div>
                      </div>

                      {/* Cover preview & change */}
                      <div className="flex items-center gap-3.5 p-3 rounded-xl bg-[var(--surface-3)]/60 border border-[var(--border)]">
                        <div
                          className="size-14 rounded-xl bg-cover bg-center border border-[var(--border)] relative group shrink-0 bg-slate-800"
                          style={coverPreview ? { backgroundImage: `url(${coverPreview})` } : undefined}
                        >
                          <button
                            type="button"
                            onClick={() => coverRef.current?.click()}
                            className="absolute inset-0 rounded-xl bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity cursor-pointer"
                          >
                            <ImagePlus className="size-4" />
                          </button>
                        </div>
                        <div className="space-y-1 min-w-0">
                          <p className="text-xs font-semibold truncate text-[var(--foreground)]">Cover Banner</p>
                          <button
                            type="button"
                            onClick={() => coverRef.current?.click()}
                            className="px-2.5 py-1 rounded-lg bg-primary/15 text-primary text-[11px] font-semibold hover:bg-primary/25 transition-colors cursor-pointer"
                          >
                            Upload Banner
                          </button>
                          <input
                            ref={coverRef}
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp"
                            className="hidden"
                            onChange={handleCoverPhotoChange}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Core Identity Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Full Name</Label>
                      <Input
                        value={profileInput.fullName}
                        onChange={(e) =>
                          setProfileInput({ ...profileInput, fullName: e.target.value })
                        }
                        placeholder="e.g. Partha Pattanayak"
                        className="bg-[var(--surface-2)]/60"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold">Username</Label>
                        {usernameFeedback && (
                          <span
                            className={`text-[11px] font-medium transition-colors ${
                              usernameCheckState === "available"
                                ? "text-emerald-400 font-semibold"
                                : usernameCheckState === "current"
                                  ? "text-primary/90"
                                  : usernameCheckState === "taken"
                                    ? "text-rose-400 font-semibold"
                                    : usernameCheckState === "invalid"
                                      ? "text-amber-400"
                                      : "text-[var(--muted-foreground)]"
                            }`}
                          >
                            {usernameFeedback}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[var(--muted-foreground)] select-none">
                          @
                        </span>
                        <Input
                          value={profileInput.username}
                          onChange={(e) =>
                            setProfileInput({
                              ...profileInput,
                              username: e.target.value.toLowerCase().trim(),
                            })
                          }
                          placeholder="your_unique_handle"
                          className={`bg-[var(--surface-2)]/60 pl-7 pr-9 font-mono text-xs transition-colors ${
                            usernameCheckState === "available"
                              ? "border-emerald-500/50 focus-visible:ring-emerald-500/30"
                              : usernameCheckState === "taken"
                                ? "border-rose-500/60 focus-visible:ring-rose-500/30"
                                : ""
                          }`}
                        />
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                          {usernameCheckState === "checking" && (
                            <Loader2 className="size-4 animate-spin text-[var(--muted-foreground)]" />
                          )}
                          {usernameCheckState === "available" && (
                            <CheckCircle2 className="size-4 text-emerald-500" />
                          )}
                          {usernameCheckState === "current" && (
                            <Check className="size-4 text-primary" />
                          )}
                          {usernameCheckState === "taken" && (
                            <XCircle className="size-4 text-rose-500" />
                          )}
                          {usernameCheckState === "invalid" && (
                            <AlertCircle className="size-4 text-amber-500" />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Location Country & Birthday */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold flex items-center gap-1">
                        <MapPin className="size-3 text-red-400" /> Location / Country
                      </Label>
                      <Input
                        value={profileInput.country}
                        onChange={(e) =>
                          setProfileInput({ ...profileInput, country: e.target.value })
                        }
                        placeholder="e.g. India, United States, UK"
                        className="bg-[var(--surface-2)]/60"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold flex items-center gap-1">
                        <Calendar className="size-3 text-indigo-400" /> Date of Birth
                      </Label>
                      <Input
                        type="date"
                        value={profileInput.dateOfBirth}
                        onChange={(e) =>
                          setProfileInput({ ...profileInput, dateOfBirth: e.target.value })
                        }
                        className="bg-[var(--surface-2)]/60"
                      />
                    </div>
                  </div>

                  {/* Gender & Website */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Gender</Label>
                      <Select
                        value={profileInput.gender}
                        onValueChange={(val) =>
                          setProfileInput({ ...profileInput, gender: val })
                        }
                      >
                        <SelectTrigger className="bg-[var(--surface-2)]/60">
                          <SelectValue placeholder="Select gender" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="male">Male</SelectItem>
                          <SelectItem value="female">Female</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Website / Portfolio</Label>
                      <Input
                        value={profileInput.website}
                        onChange={(e) =>
                          setProfileInput({ ...profileInput, website: e.target.value })
                        }
                        placeholder="https://yourportfolio.dev"
                        className="bg-[var(--surface-2)]/60"
                      />
                    </div>
                  </div>

                  {/* Bio */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Bio</Label>
                    <Textarea
                      value={profileInput.bio}
                      onChange={(e) =>
                        setProfileInput({ ...profileInput, bio: e.target.value })
                      }
                      placeholder="Tell the community about yourself…"
                      rows={3}
                      maxLength={300}
                      className="bg-[var(--surface-2)]/60 resize-none"
                    />
                    <span className="text-[10px] text-[var(--muted-foreground)] block text-right">
                      {profileInput.bio.length} / 300
                    </span>
                  </div>

                  {/* Social Media Links Section */}
                  <div className="p-4 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-3.5">
                    <div>
                      <p className="text-xs font-bold text-[var(--foreground)]">Social Media Links</p>
                      <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                        Add your links and select up to <strong>2 platforms</strong> to feature prominently on your profile banner.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Instagram */}
                      <div className="space-y-1">
                        <Label className="text-[11px] flex items-center justify-between">
                          <span className="flex items-center gap-1 font-semibold">
                            <Instagram className="size-3 text-pink-400" /> Instagram
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleFeaturedPlatform("instagram")}
                            className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
                              profileInput.featuredSocialPlatforms?.includes("instagram")
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-[var(--surface-3)] text-[var(--muted-foreground)] border-[var(--border)]"
                            }`}
                          >
                            {profileInput.featuredSocialPlatforms?.includes("instagram") ? "Featured ★" : "+ Feature"}
                          </button>
                        </Label>
                        <Input
                          value={profileInput.socialLinks?.instagram || ""}
                          onChange={(e) =>
                            setProfileInput({
                              ...profileInput,
                              socialLinks: { ...profileInput.socialLinks, instagram: e.target.value },
                            })
                          }
                          placeholder="username or URL"
                          className="bg-[var(--surface-3)]/60 text-xs"
                        />
                      </div>

                      {/* GitHub */}
                      <div className="space-y-1">
                        <Label className="text-[11px] flex items-center justify-between">
                          <span className="flex items-center gap-1 font-semibold">
                            <Github className="size-3 text-zinc-300" /> GitHub
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleFeaturedPlatform("github")}
                            className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
                              profileInput.featuredSocialPlatforms?.includes("github")
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-[var(--surface-3)] text-[var(--muted-foreground)] border-[var(--border)]"
                            }`}
                          >
                            {profileInput.featuredSocialPlatforms?.includes("github") ? "Featured ★" : "+ Feature"}
                          </button>
                        </Label>
                        <Input
                          value={profileInput.socialLinks?.github || ""}
                          onChange={(e) =>
                            setProfileInput({
                              ...profileInput,
                              socialLinks: { ...profileInput.socialLinks, github: e.target.value },
                            })
                          }
                          placeholder="username or URL"
                          className="bg-[var(--surface-3)]/60 text-xs"
                        />
                      </div>

                      {/* Twitter / X */}
                      <div className="space-y-1">
                        <Label className="text-[11px] flex items-center justify-between">
                          <span className="flex items-center gap-1 font-semibold">
                            <Twitter className="size-3 text-cyan-400" /> Twitter / X
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleFeaturedPlatform("twitter")}
                            className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
                              profileInput.featuredSocialPlatforms?.includes("twitter")
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-[var(--surface-3)] text-[var(--muted-foreground)] border-[var(--border)]"
                            }`}
                          >
                            {profileInput.featuredSocialPlatforms?.includes("twitter") ? "Featured ★" : "+ Feature"}
                          </button>
                        </Label>
                        <Input
                          value={profileInput.socialLinks?.twitter || ""}
                          onChange={(e) =>
                            setProfileInput({
                              ...profileInput,
                              socialLinks: { ...profileInput.socialLinks, twitter: e.target.value },
                            })
                          }
                          placeholder="handle or URL"
                          className="bg-[var(--surface-3)]/60 text-xs"
                        />
                      </div>

                      {/* YouTube */}
                      <div className="space-y-1">
                        <Label className="text-[11px] flex items-center justify-between">
                          <span className="flex items-center gap-1 font-semibold">
                            <Youtube className="size-3 text-red-500" /> YouTube
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleFeaturedPlatform("youtube")}
                            className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
                              profileInput.featuredSocialPlatforms?.includes("youtube")
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-[var(--surface-3)] text-[var(--muted-foreground)] border-[var(--border)]"
                            }`}
                          >
                            {profileInput.featuredSocialPlatforms?.includes("youtube") ? "Featured ★" : "+ Feature"}
                          </button>
                        </Label>
                        <Input
                          value={profileInput.socialLinks?.youtube || ""}
                          onChange={(e) =>
                            setProfileInput({
                              ...profileInput,
                              socialLinks: { ...profileInput.socialLinks, youtube: e.target.value },
                            })
                          }
                          placeholder="@channel or URL"
                          className="bg-[var(--surface-3)]/60 text-xs"
                        />
                      </div>

                      {/* LinkedIn */}
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-[11px] flex items-center justify-between">
                          <span className="flex items-center gap-1 font-semibold">
                            <Linkedin className="size-3 text-blue-400" /> LinkedIn
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleFeaturedPlatform("linkedin")}
                            className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
                              profileInput.featuredSocialPlatforms?.includes("linkedin")
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-[var(--surface-3)] text-[var(--muted-foreground)] border-[var(--border)]"
                            }`}
                          >
                            {profileInput.featuredSocialPlatforms?.includes("linkedin") ? "Featured ★" : "+ Feature"}
                          </button>
                        </Label>
                        <Input
                          value={profileInput.socialLinks?.linkedin || ""}
                          onChange={(e) =>
                            setProfileInput({
                              ...profileInput,
                              socialLinks: { ...profileInput.socialLinks, linkedin: e.target.value },
                            })
                          }
                          placeholder="in/username or profile URL"
                          className="bg-[var(--surface-3)]/60 text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(false)}
                      className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)] transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={profileLoading}
                      className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-semibold hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-primary/25 disabled:opacity-50 cursor-pointer"
                    >
                      {profileLoading ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Save className="size-4" />
                      )}
                      Save Changes
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* ═══════════ 2. ACCOUNT & SECURITY ═══════════ */}
          {activeTab === "security" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  Account & Password Security
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Change your password with verified OTP and monitor active login sessions.
                </p>
              </div>

              {/* Password Reset Component Box */}
              <div className="p-5 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)]">
                <h3 className="text-sm font-bold mb-3 flex items-center gap-2 text-[var(--foreground)]">
                  <Lock className="size-4 text-primary" />
                  Change Password
                </h3>
                <PasswordResetForm email={user?.email} emailLocked={true} />
              </div>

              {/* Active Sessions */}
              <div className="p-5 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--foreground)]">
                    <ShieldCheck className="size-4 text-emerald-400" />
                    Recognized Devices & Active Sessions
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[var(--muted-foreground)]">
                      {sessionsLoading && sessions.length === 0
                        ? "Checking…"
                        : `${Math.max(1, sessions.length)} Active ${
                            sessions.length === 1 ? "Session" : "Sessions"
                          }`}
                    </span>
                    <button
                      type="button"
                      onClick={loadActiveSessions}
                      disabled={sessionsLoading}
                      title="Refresh active sessions"
                      className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface)] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`size-3.5 ${sessionsLoading ? "animate-spin" : ""}`}
                      />
                    </button>
                  </div>
                </div>

                {sessions.length === 0 && sessionsLoading ? (
                  <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)] py-3">
                    <Loader2 className="size-4 animate-spin" />
                    Loading active devices…
                  </div>
                ) : sessions.length === 0 ? (
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]/60">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                        {currentDevice.isMobile ? (
                          <Smartphone className="size-5" />
                        ) : (
                          <Laptop className="size-5" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs sm:text-sm font-semibold text-[var(--foreground)] flex items-center gap-2">
                          <span>{currentDevice.os} • {currentDevice.browser}</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            THIS DEVICE
                          </span>
                        </p>
                        <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                          Active right now • Authenticated via secure HTTP-only session
                        </p>
                      </div>
                    </div>
                    <span className="size-2.5 rounded-full bg-emerald-400 animate-pulse" title="Online" />
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {sessions.map((s) => {
                      const isMobile = s.deviceType === "mobile" || s.deviceType === "tablet";
                      return (
                        <div
                          key={s.sessionId}
                          className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]/60"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`p-2.5 rounded-xl shrink-0 ${
                                s.isCurrent
                                  ? "bg-primary/10 text-primary"
                                  : "bg-[var(--surface-2)] text-[var(--muted-foreground)]"
                              }`}
                            >
                              {isMobile ? (
                                <Smartphone className="size-5" />
                              ) : (
                                <Laptop className="size-5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-[var(--foreground)] flex items-center gap-2 flex-wrap">
                                <span className="truncate">
                                  {s.os} • {s.browser}
                                </span>
                                {s.isCurrent && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                    THIS DEVICE
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5 truncate">
                                {s.isCurrent ? "Active right now" : formatLastActive(s.lastActiveAt)}
                                {s.ip ? ` • IP ${s.ip}` : ""}
                              </p>
                            </div>
                          </div>

                          {s.isCurrent ? (
                            <span
                              className="size-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0"
                              title="Online"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRevokeSession(s.sessionId)}
                              disabled={revokingSessionId === s.sessionId}
                              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition-all cursor-pointer disabled:opacity-50"
                            >
                              {revokingSessionId === s.sessionId ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <LogOut className="size-3" />
                              )}
                              Sign out
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-[var(--border)]/40">
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Notice an unfamiliar device? You can sign out other sessions immediately.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLogoutOthersPassword("");
                      setLogoutOthersModalOpen(true);
                    }}
                    disabled={sessions.length > 0 && sessions.every((s) => s.isCurrent)}
                    className="self-start sm:self-auto px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--danger)] bg-[var(--danger)]/8 hover:bg-[var(--danger)]/15 border border-[var(--danger)]/20 transition-all active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    Log Out of Other Sessions
                  </button>
                </div>
              </div>

              {/* Password Confirmation Modal for Logging Out Other Sessions */}
              <Dialog open={logoutOthersModalOpen} onOpenChange={setLogoutOthersModalOpen}>
                <DialogContent className="max-w-md bg-[var(--surface)] border-[var(--border)] text-[var(--foreground)]">
                  <DialogHeader>
                    <DialogTitle className="text-base sm:text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                      <Lock className="size-5 text-primary" />
                      Confirm Password to Sign Out Other Devices
                    </DialogTitle>
                  </DialogHeader>

                  <form onSubmit={handleLogoutOtherSessions} className="space-y-4 pt-2">
                    <p className="text-xs text-[var(--muted-foreground)]">
                      For your account security, please enter your Nova password to invalidate all other active sessions. Your current device will remain logged in.
                    </p>
                    <div className="relative">
                      <Input
                        type={showLogoutPassword ? "text" : "password"}
                        placeholder="Enter your current password"
                        value={logoutOthersPassword}
                        onChange={(e) => setLogoutOthersPassword(e.target.value)}
                        className="bg-[var(--surface-2)] pr-10"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setShowLogoutPassword(!showLogoutPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      >
                        {showLogoutPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setLogoutOthersModalOpen(false)}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={logoutOthersLoading || !logoutOthersPassword.trim()}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:brightness-110 disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {logoutOthersLoading && <Loader2 className="size-3.5 animate-spin" />}
                        Confirm & Sign Out Others
                      </button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          )}

          {/* ═══════════ 3. PRIVACY & SAFETY ═══════════ */}
          {activeTab === "privacy" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  Privacy & Safety Controls
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Control who sees your posts, presence, and status.
                </p>
              </div>

              <div className="space-y-4">
                {/* Private Account */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)]">
                  <div className="space-y-0.5 max-w-[80%]">
                    <p className="text-sm font-bold text-[var(--foreground)]">
                      Private Account
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      When your account is private, only people you approve can see your photos, videos, and profile details.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPrivate(!isPrivate)}
                    className={`
                      relative w-11 h-6 rounded-full transition-colors duration-200 outline-none
                      ${isPrivate ? "bg-primary" : "bg-[var(--surface-3)]"}
                    `}
                  >
                    <span
                      className={`
                        block size-4 rounded-full bg-white transition-transform duration-200 shadow-md
                        ${isPrivate ? "translate-x-6" : "translate-x-1"}
                      `}
                    />
                  </button>
                </div>

                {/* Show Last Seen / Online Status */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)]">
                  <div className="space-y-0.5 max-w-[80%]">
                    <p className="text-sm font-bold text-[var(--foreground)]">
                      Show Online & Last Seen Status
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Allow accounts you follow and anyone you message to see when you were last active or currently online.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLastSeen(!showLastSeen)}
                    className={`
                      relative w-11 h-6 rounded-full transition-colors duration-200 outline-none
                      ${showLastSeen ? "bg-primary" : "bg-[var(--surface-3)]"}
                    `}
                  >
                    <span
                      className={`
                        block size-4 rounded-full bg-white transition-transform duration-200 shadow-md
                        ${showLastSeen ? "translate-x-6" : "translate-x-1"}
                      `}
                    />
                  </button>
                </div>

                {/* Who Can Message */}
                <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-2">
                  <p className="text-sm font-bold text-[var(--foreground)]">
                    Direct Message Permissions
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Choose who is allowed to send you direct chat messages.
                  </p>
                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setWhoCanMessage("everyone")}
                      className={`
                        px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all
                        ${
                          whoCanMessage === "everyone"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-[var(--surface)] text-[var(--muted-foreground)] border-[var(--border)]"
                        }
                      `}
                    >
                      Everyone
                    </button>
                    <button
                      type="button"
                      onClick={() => setWhoCanMessage("followers")}
                      className={`
                        px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all
                        ${
                          whoCanMessage === "followers"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-[var(--surface)] text-[var(--muted-foreground)] border-[var(--border)]"
                        }
                      `}
                    >
                      Followers Only
                    </button>
                    <button
                      type="button"
                      onClick={() => setWhoCanMessage("no_one")}
                      className={`
                        px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all
                        ${
                          whoCanMessage === "no_one"
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-[var(--surface)] text-[var(--muted-foreground)] border-[var(--border)]"
                        }
                      `}
                    >
                      No One
                    </button>
                  </div>
                </div>

                {/* Who Can Tag You in Posts */}
                <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-2">
                  <p className="text-sm font-bold text-[var(--foreground)]">
                    Who Can Tag You in Posts
                  </p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Control who is allowed to tag you in photos and moments.
                  </p>
                  <div className="flex items-center gap-2.5 pt-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setTaggingPrivacy("everyone")}
                      className={`
                        px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer
                        ${
                          taggingPrivacy === "everyone"
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-[var(--surface)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]"
                        }
                      `}
                    >
                      Everyone
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaggingPrivacy("following")}
                      className={`
                        px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer
                        ${
                          taggingPrivacy === "following"
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-[var(--surface)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]"
                        }
                      `}
                    >
                      People You Follow Only
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaggingPrivacy("no_one")}
                      className={`
                        px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer
                        ${
                          taggingPrivacy === "no_one"
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-[var(--surface)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]"
                        }
                      `}
                    >
                      No One (Disallow Tagging)
                    </button>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSavePrivacy}
                    disabled={privacySaving}
                    className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-semibold hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-primary/25 disabled:opacity-50"
                  >
                    {privacySaving ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Save Privacy Settings
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ═══════════ 4. CHAT & MESSAGING ═══════════ */}
          {activeTab === "chat" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  Chat & Direct Messaging Preferences
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Configure message audio feedback, read receipts, and delivery tags.
                </p>
              </div>

              <div className="space-y-4">
                {/* Read Receipts */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)]">
                  <div className="space-y-0.5 max-w-[80%]">
                    <p className="text-sm font-bold text-[var(--foreground)]">
                      Read Receipts (Double Blue Ticks)
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      If turned off, you won't send or see read receipts when messages are opened.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleReadReceipts}
                    className={`
                      relative w-11 h-6 rounded-full transition-colors duration-200 outline-none
                      ${readReceipts ? "bg-primary" : "bg-[var(--surface-3)]"}
                    `}
                  >
                    <span
                      className={`
                        block size-4 rounded-full bg-white transition-transform duration-200 shadow-md
                        ${readReceipts ? "translate-x-6" : "translate-x-1"}
                      `}
                    />
                  </button>
                </div>

                {/* In-app Message Sounds */}
                <div className="flex items-center justify-between p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)]">
                  <div className="space-y-0.5 max-w-[80%]">
                    <p className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                      {soundEnabled ? (
                        <Volume2 className="size-4 text-primary" />
                      ) : (
                        <VolumeX className="size-4 text-[var(--muted-foreground)]" />
                      )}
                      In-App Sound Effects
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Play audio pops and chimes when sending and receiving live chat messages or reactions.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleSound}
                    className={`
                      relative w-11 h-6 rounded-full transition-colors duration-200 outline-none
                      ${soundEnabled ? "bg-primary" : "bg-[var(--surface-3)]"}
                    `}
                  >
                    <span
                      className={`
                        block size-4 rounded-full bg-white transition-transform duration-200 shadow-md
                        ${soundEnabled ? "translate-x-6" : "translate-x-1"}
                      `}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ═══════════ 5. NOTIFICATIONS ═══════════ */}
          {activeTab === "notifications" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  Notification Alerts & Push Preferences
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Choose which activities trigger real-time notifications on your device.
                </p>
              </div>

              {/* ── Background Web Push Card ── */}
              <div className="p-4 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="size-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 mt-0.5">
                      <BellRing className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[var(--foreground)]">
                          Background Push Notifications
                        </p>
                        {pushState.subscribed && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            Active
                          </span>
                        )}
                        {!pushState.subscribed && pushState.permission === "denied" && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                            Blocked
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                        Get instant message, like, comment, and follow alerts even when Nova is closed.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={
                      pushBusy ||
                      pushState.loading ||
                      !pushState.supported ||
                      !pushState.configured
                    }
                    onClick={handleTogglePush}
                    className={`
                      relative shrink-0 w-11 h-6 rounded-full transition-colors duration-200 outline-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed
                      ${pushState.subscribed ? "bg-primary" : "bg-[var(--surface-3)]"}
                    `}
                  >
                    <span
                      className={`
                        block size-4 rounded-full bg-white transition-transform duration-200 shadow-md
                        ${pushState.subscribed ? "translate-x-6" : "translate-x-1"}
                      `}
                    />
                  </button>
                </div>

                {!pushState.loading && !pushState.supported && (
                  <p className="text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                    {isIosDevice() && !pwaInstalled
                      ? "On iPhone/iPad, install Nova to your Home Screen first (Safari Share → Add to Home Screen) to enable push alerts."
                      : "This browser does not support Web Push notifications."}
                  </p>
                )}

                {!pushState.loading && pushState.supported && !pushState.configured && (
                  <p className="text-[11px] text-[var(--muted-foreground)] bg-[var(--surface)]/70 border border-[var(--border)] rounded-xl px-3 py-2">
                    Server push keys are not configured yet. Add VAPID keys in your backend environment to activate background alerts.
                  </p>
                )}

                {pushState.subscribed && (
                  <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                    <span className="text-[11px] text-[var(--muted-foreground)]">
                      Active on {pushState.subscribedCount}{" "}
                      {pushState.subscribedCount === 1 ? "device" : "devices"}
                    </span>
                    <button
                      type="button"
                      onClick={handleSendTestPush}
                      disabled={testPushBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/15 hover:bg-primary/25 text-primary text-[11px] font-semibold transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {testPushBusy ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Send className="size-3" />
                      )}
                      Send Test Alert
                    </button>
                  </div>
                )}
              </div>

              {/* ── Install Nova App (PWA) Card ── */}
              <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)]">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/pwa-192x192.png"
                    alt="Nova"
                    className="size-9 rounded-xl shrink-0 ring-1 ring-white/10"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--foreground)]">
                      Install Nova App
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)] truncate">
                      {pwaInstalled
                        ? "Nova is running as an installed app."
                        : "Add Nova to your home screen or desktop for faster access."}
                    </p>
                  </div>
                </div>
                {pwaInstalled ? (
                  <span className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    Installed
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleInstallPwa}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                  >
                    <Download className="size-3.5" />
                    {pwaInstallReady ? "Install" : "How to Install"}
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {[
                  {
                    id: "messages",
                    label: "Direct & Chat Messages",
                    desc: "Real-time notifications and alerts for incoming messages from all users",
                    val: notifMessages,
                    setter: setNotifMessages,
                    key: "nova_notif_messages",
                  },
                  {
                    id: "likes",
                    label: "Likes on your posts",
                    desc: "When someone hearts your photos or videos",
                    val: notifLikes,
                    setter: setNotifLikes,
                    key: "nova_notif_likes",
                  },
                  {
                    id: "comments",
                    label: "Comments & Replies",
                    desc: "When someone comments on your post or replies to your comment",
                    val: notifComments,
                    setter: setNotifComments,
                    key: "nova_notif_comments",
                  },
                  {
                    id: "reposts",
                    label: "Reposts & Quotes",
                    desc: "When another user re-shares your post to their profile",
                    val: notifReposts,
                    setter: setNotifReposts,
                    key: "nova_notif_reposts",
                  },
                  {
                    id: "follows",
                    label: "New Followers",
                    desc: "When someone begins following your profile",
                    val: notifFollows,
                    setter: setNotifFollows,
                    key: "nova_notif_follows",
                  },
                ].map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)]"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[var(--foreground)]">
                        {item.label}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {item.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveNotifPref(item.key, !item.val, item.setter)}
                      className={`
                        relative w-11 h-6 rounded-full transition-colors duration-200 outline-none
                        ${item.val ? "bg-primary" : "bg-[var(--surface-3)]"}
                      `}
                    >
                      <span
                        className={`
                          block size-4 rounded-full bg-white transition-transform duration-200 shadow-md
                          ${item.val ? "translate-x-6" : "translate-x-1"}
                        `}
                      />
                    </button>
                  </div>
                ))}
              </div>

              {/* ── Creator Bell & Pulse Muted Manager ── */}
              <div className="space-y-4 pt-2">
                {/* Creator Bell Subscriptions */}
                <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BellRing className="size-4 text-primary" />
                      <h3 className="text-sm font-bold text-[var(--foreground)]">
                        Creator Bell Alerts
                      </h3>
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--muted-foreground)]">
                      {prefLists.notifyFromUsers.length} active
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    People you get notified about whenever they share a new post or Pulse.
                  </p>
                  {prefLists.loading ? (
                    <div className="flex items-center gap-2 py-2 text-xs text-[var(--muted-foreground)]">
                      <Loader2 className="size-3.5 animate-spin text-primary" />
                      <span>Loading list…</span>
                    </div>
                  ) : prefLists.notifyFromUsers.length === 0 ? (
                    <p className="text-xs text-[var(--muted-foreground)]/80 py-1">
                      No Creator Bell alerts enabled yet. Tap the bell on any followed profile.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {prefLists.notifyFromUsers.map((u) => (
                        <div
                          key={u._id}
                          className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--surface)]/70 border border-[var(--border)]/60"
                        >
                          <button
                            type="button"
                            onClick={() => navigate(`/profile/${u.username || u._id}`)}
                            className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
                          >
                            <Avatar className="size-8 ring-1 ring-[var(--border)]">
                              <AvatarImage src={u.profilePicture} />
                              <AvatarFallback className="text-[11px] font-bold">
                                {getDisplayName(u, "U").charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                                {getDisplayName(u, "User")}
                              </p>
                              <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                                @{u.username}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={prefListBusyId === `bell-${u._id}`}
                            onClick={() => handleTurnOffCreatorBell(u)}
                            className="px-3 py-1.5 rounded-lg bg-[var(--surface-2)] hover:bg-rose-500/15 hover:text-rose-400 border border-[var(--border)] text-[11px] font-semibold text-[var(--foreground)] cursor-pointer transition-colors disabled:opacity-50 shrink-0"
                          >
                            {prefListBusyId === `bell-${u._id}` ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              "Turn off"
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Muted in Pulse */}
                <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <VolumeX className="size-4 text-[var(--muted-foreground)]" />
                      <h3 className="text-sm font-bold text-[var(--foreground)]">
                        Muted in Pulse
                      </h3>
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--muted-foreground)]">
                      {prefLists.pulseMutedUsers.length} muted
                    </span>
                  </div>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Authors hidden from your Nova Pulse feed (still visible on normal Feed).
                  </p>
                  {prefLists.loading ? (
                    <div className="flex items-center gap-2 py-2 text-xs text-[var(--muted-foreground)]">
                      <Loader2 className="size-3.5 animate-spin text-primary" />
                      <span>Loading list…</span>
                    </div>
                  ) : prefLists.pulseMutedUsers.length === 0 ? (
                    <p className="text-xs text-[var(--muted-foreground)]/80 py-1">
                      You haven't muted anyone in Pulse.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {prefLists.pulseMutedUsers.map((u) => (
                        <div
                          key={u._id}
                          className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--surface)]/70 border border-[var(--border)]/60"
                        >
                          <button
                            type="button"
                            onClick={() => navigate(`/profile/${u.username || u._id}`)}
                            className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
                          >
                            <Avatar className="size-8 ring-1 ring-[var(--border)]">
                              <AvatarImage src={u.profilePicture} />
                              <AvatarFallback className="text-[11px] font-bold">
                                {getDisplayName(u, "U").charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--foreground)] truncate">
                                {getDisplayName(u, "User")}
                              </p>
                              <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                                @{u.username}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={prefListBusyId === `mute-${u._id}`}
                            onClick={() => handleUnmutePulseUser(u)}
                            className="px-3 py-1.5 rounded-lg bg-primary/15 hover:bg-primary/25 border border-primary/30 text-[11px] font-semibold text-primary cursor-pointer transition-colors disabled:opacity-50 shrink-0"
                          >
                            {prefListBusyId === `mute-${u._id}` ? (
                              <Loader2 className="size-3 animate-spin" />
                            ) : (
                              "Unmute"
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ═══════════ 6. APPEARANCE & DISPLAY ═══════════ */}
          {activeTab === "appearance" && (
            <div className="space-y-8">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                  <Palette className="size-5 text-[var(--primary)]" />
                  Appearance & Theme Studio
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Personalize your entire Nova experience with custom dark & light ambient palettes and vibrant gradient buttons.
                </p>
              </div>

              {/* ── 1. MODE SELECTOR (Light vs Dark) ── */}
              <div className="space-y-3">
                <label className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Display Mode
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {/* Light Mode Card */}
                  <button
                    type="button"
                    onClick={() => setTheme("light")}
                    className={`
                      relative p-4 rounded-2xl border text-left transition-all duration-200
                      ${
                        !dark
                          ? "bg-[var(--surface-2)] border-[var(--primary)] shadow-lg shadow-[var(--glow)]"
                          : "bg-[var(--surface-2)]/40 border-[var(--border)] hover:border-[var(--primary)]/50"
                      }
                    `}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="size-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                        <Sun className="size-5" />
                      </div>
                      {!dark && (
                        <span className="size-5 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center">
                          <Check className="size-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-[var(--foreground)]">
                      Light Mode
                    </p>
                    <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                      Clean, refreshing daylight ambiance
                    </p>
                  </button>

                  {/* Dark Mode Card */}
                  <button
                    type="button"
                    onClick={() => setTheme("dark")}
                    className={`
                      relative p-4 rounded-2xl border text-left transition-all duration-200
                      ${
                        dark
                          ? "bg-[var(--surface-2)] border-[var(--primary)] shadow-lg shadow-[var(--glow)]"
                          : "bg-[var(--surface-2)]/40 border-[var(--border)] hover:border-[var(--primary)]/50"
                      }
                    `}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="size-9 rounded-xl bg-indigo-500/10 text-[var(--primary)] flex items-center justify-center">
                        <Moon className="size-5" />
                      </div>
                      {dark && (
                        <span className="size-5 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center">
                          <Check className="size-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-[var(--foreground)]">
                      Dark Mode
                    </p>
                    <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                      Sleek midnight & OLED ambient shades
                    </p>
                  </button>
                </div>
              </div>

              {/* ── 2. BASE THEME SHADES (Palette) ── */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                      {dark ? "Dark Mode Atmosphere" : "Light Mode Atmosphere"}
                    </label>
                    <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                      Select your preferred background and card depth palette.
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--primary)]/15 text-[var(--primary)]">
                    {dark ? `${shadesDark.length} Palettes` : `${shadesLight.length} Palettes`}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(dark ? shadesDark : shadesLight).map((shade) => {
                    const isSelected = activeShade === shade.id;
                    return (
                      <button
                        key={shade.id}
                        type="button"
                        onClick={() => {
                          if (dark) setDarkShade(shade.id);
                          else setLightShade(shade.id);
                          toast.success(`Theme switched to ${shade.name}`);
                        }}
                        className={`
                          group relative p-3.5 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between
                          ${
                            isSelected
                              ? "bg-[var(--surface-2)] border-[var(--primary)] shadow-md shadow-[var(--glow)]"
                              : "bg-[var(--surface-2)]/40 border-[var(--border)] hover:border-[var(--primary)]/40 hover:bg-[var(--surface-2)]/70"
                          }
                        `}
                      >
                        {/* Mini UI Swatch Preview Box */}
                        <div
                          className="w-full h-16 rounded-xl p-2 mb-3 border relative overflow-hidden flex flex-col justify-between"
                          style={{
                            backgroundColor: shade.bg,
                            borderColor: isSelected ? "var(--primary)" : "rgba(128,128,128,0.2)",
                          }}
                        >
                          {/* Mini header bar */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1">
                              <div
                                className="size-2 rounded-full"
                                style={{ backgroundColor: shade.accent }}
                              />
                              <div
                                className="w-8 h-1.5 rounded-full opacity-40"
                                style={{ backgroundColor: shade.accent }}
                              />
                            </div>
                            <div
                              className="size-2 rounded-full opacity-30"
                              style={{ backgroundColor: shade.accent }}
                            />
                          </div>

                          {/* Mini surface card */}
                          <div
                            className="w-full h-7 rounded-lg p-1.5 flex items-center justify-between shadow-xs border"
                            style={{
                              backgroundColor: shade.surface,
                              borderColor: "rgba(128,128,128,0.15)",
                            }}
                          >
                            <div
                              className="w-12 h-1.5 rounded-full opacity-60"
                              style={{ backgroundColor: shade.accent }}
                            />
                            <div
                              className="w-4 h-3 rounded-md"
                              style={{ backgroundColor: shade.accent }}
                            />
                          </div>
                        </div>

                        {/* Title, Badge & Description */}
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="text-xs font-bold text-[var(--foreground)] truncate">
                              {shade.name}
                            </span>
                            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--surface-3)] text-[var(--muted-foreground)] shrink-0">
                              {shade.badge}
                            </span>
                          </div>
                          <p className="text-[10.5px] text-[var(--muted-foreground)] line-clamp-1">
                            {shade.desc}
                          </p>
                        </div>

                        {/* Selected Checkmark Badge */}
                        {isSelected && (
                          <div className="absolute top-2.5 right-2.5 size-5 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center shadow-md">
                            <Check className="size-3 stroke-[3]" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ── 3. BUTTON & ACCENT COLORS (Gradients + Normal Solid Vibrants) ── */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)] flex items-center gap-1.5">
                      <Sparkles className="size-3.5 text-amber-400" />
                      Button & Accent Colors
                    </label>
                    <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                      Customizes action buttons, glows, badges, and active menu highlights across Nova.
                    </p>
                  </div>

                  {/* Filter Sub-Tabs */}
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-3)] border border-[var(--border)] shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setAccentTab("all")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                        accentTab === "all"
                          ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs"
                          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      All ({accents.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccentTab("gradient")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                        accentTab === "gradient"
                          ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs"
                          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      🌈 Gradients ({accentsGradient?.length || 8})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccentTab("solid")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                        accentTab === "solid"
                          ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs"
                          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      🎨 Solid ({accentsSolid?.length || 8})
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {(accentTab === "gradient"
                    ? accentsGradient || []
                    : accentTab === "solid"
                    ? accentsSolid || []
                    : accents
                  ).map((acc) => {
                    const isSelected = accent === acc.id;
                    const isSolid = acc.isSolid;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => {
                          setAccent(acc.id);
                          toast.success(`Theme accent set to ${acc.name}`);
                        }}
                        className={`
                          group relative p-3 rounded-2xl border text-left transition-all duration-200
                          ${
                            isSelected
                              ? "bg-[var(--surface-2)] border-[var(--primary)] shadow-md shadow-[var(--glow)]"
                              : "bg-[var(--surface-2)]/40 border-[var(--border)] hover:border-[var(--primary)]/40 hover:bg-[var(--surface-2)]/70"
                          }
                        `}
                      >
                        {/* Preview bar */}
                        <div
                          className="w-full h-8 rounded-xl mb-2.5 shadow-sm transition-transform duration-200 group-hover:scale-[1.02] flex items-center justify-between px-2.5"
                          style={{ background: acc.grad }}
                        >
                          <span className="text-[10px] font-bold text-white drop-shadow-sm opacity-95">
                            Button
                          </span>
                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-black/35 text-white/95">
                            {isSolid ? "Solid" : "Gradient"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--foreground)] truncate">
                            {acc.name}
                          </span>
                          {isSelected && (
                            <span className="size-4 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center shrink-0">
                              <Check className="size-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ── 4. LIVE INTERACTIVE PREVIEW WIDGET ── */}
              <div className="p-4 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Live UI Preview
                  </span>
                  <span className="text-[10px] text-[var(--muted-foreground)]">
                    Instant changes across Nova
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="size-8 rounded-full bg-gradient-to-tr from-[var(--primary)] to-indigo-400 flex items-center justify-center text-white font-bold text-xs">
                        N
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[var(--foreground)] leading-none">
                          Nova Social
                        </p>
                        <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5">
                          @novaofficial · Live Theme Active
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white shadow-sm transition-all active:scale-95"
                      style={{ background: "var(--grad-btn)" }}
                    >
                      Follow
                    </button>
                  </div>

                  <p className="text-xs text-[var(--foreground)]">
                    This is how posts, profiles, chats, and buttons look with your active theme and gradient! ✨
                  </p>

                  <div className="flex items-center gap-4 text-xs text-[var(--muted-foreground)] pt-1 border-t border-[var(--border)]">
                    <span className="flex items-center gap-1 text-[var(--primary)] font-semibold">
                      <Heart className="size-3.5 fill-[var(--primary)]" /> 1.2k Likes
                    </span>
                    <span className="flex items-center gap-1">
                      <MessageCircle className="size-3.5" /> 84 Comments
                    </span>
                    <span className="flex items-center gap-1">
                      <Share2 className="size-3.5" /> Share
                    </span>
                  </div>
                </div>
              </div>

              {/* ── 5. MEDIA QUALITY SETTING ── */}
              <div className="space-y-4 pt-2 border-t border-[var(--border)]">
                <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] flex items-center justify-between">
                  <div className="space-y-0.5 max-w-[80%]">
                    <p className="text-sm font-bold text-[var(--foreground)]">
                      High Quality Media Uploads
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Always upload photos and videos in highest available resolution (uses more mobile data).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleHighQuality}
                    className={`
                      relative w-11 h-6 rounded-full transition-colors duration-200 outline-none
                      ${highQualityUpload ? "bg-primary" : "bg-[var(--surface-3)]"}
                    `}
                  >
                    <span
                      className={`
                        block size-4 rounded-full bg-white transition-transform duration-200 shadow-md
                        ${highQualityUpload ? "translate-x-6" : "translate-x-1"}
                      `}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ═══════════ 7. NOVA QR CODE ═══════════ */}
          {activeTab === "qrcode" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  Nova Profile QR Code
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Share your personal QR code so friends can scan and instantly follow your profile.
                </p>
              </div>

              <div className="p-8 rounded-3xl bg-[var(--surface-2)]/60 border border-[var(--border)] flex flex-col items-center justify-center text-center gap-4">
                <div className="size-16 rounded-2xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-xl shadow-cyan-500/25">
                  <QrCode className="size-8" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--foreground)]">
                    @{user?.username || "yourprofile"}
                  </h3>
                  <p className="text-xs text-[var(--muted-foreground)] max-w-sm">
                    Generate, customize neon color themes, download PNG, or copy your link.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:brightness-110 active:scale-95 transition-all shadow-lg shadow-primary/25"
                >
                  <Sparkles className="size-4" />
                  Open QR Code Studio
                </button>
              </div>

              <NovaQRCodeModal
                isOpen={qrModalOpen}
                onClose={() => setQrModalOpen(false)}
                url={profileUrl}
                title={user?.fullName || user?.username}
                subtitle={`@${user?.username || "nova"}`}
                avatar={user?.profilePicture}
                type="profile"
              />
            </div>
          )}

          {/* ═══════════ 8. YOUR ACTIVITY ═══════════ */}
          {activeTab === "activity" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  Your Activity & Insights
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Review time spent on Nova and account stats.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-[var(--muted-foreground)]">
                    <span className="text-xs font-medium">Time Today</span>
                    <Clock className="size-4 text-primary" />
                  </div>
                  <p className="text-2xl font-bold text-[var(--foreground)]">
                    {timeSpentMins}m
                  </p>
                  <p className="text-[10px] text-emerald-400">Daily average: ~42m</p>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-[var(--muted-foreground)]">
                    <span className="text-xs font-medium">Posts Shared</span>
                    <Heart className="size-4 text-rose-400" />
                  </div>
                  <p className="text-2xl font-bold text-[var(--foreground)]">
                    {user?.posts?.length || 0}
                  </p>
                  <p className="text-[10px] text-[var(--muted-foreground)]">Total creations</p>
                </div>

                <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-[var(--muted-foreground)]">
                    <span className="text-xs font-medium">Bookmarks</span>
                    <Bookmark className="size-4 text-amber-400" />
                  </div>
                  <p className="text-2xl font-bold text-[var(--foreground)]">
                    {user?.bookmarks?.length || 0}
                  </p>
                  <p className="text-[10px] text-[var(--muted-foreground)]">Saved to collections</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[var(--surface-2)]/40 border border-[var(--border)] flex items-center justify-between">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-[var(--foreground)]">
                    Quick Access to Saved Collections
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Organize, manage, or export your saved posts
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/profile/${user?.username || user?._id}`, {
                      state: { tab: "saved" },
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-[var(--surface-3)] hover:bg-primary/20 text-xs font-semibold text-primary transition-all"
                >
                  Go to Saved →
                </button>
              </div>
            </div>
          )}

          {/* ═══════════ 9. ACCOUNT MANAGEMENT & ABOUT ═══════════ */}
          {activeTab === "account" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  Account Management & Data
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Clear local cache, inspect application version, or delete your account.
                </p>
              </div>

              {/* Data & Cache purge */}
              <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-3">
                <p className="text-sm font-bold text-[var(--foreground)]">
                  Local Storage & Search History
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleClearSearchHistory}
                    className="px-3.5 py-1.5 rounded-xl bg-[var(--surface-3)] hover:bg-[var(--surface-4)] text-xs font-semibold text-[var(--foreground)] transition-all"
                  >
                    Clear Search History
                  </button>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="px-3.5 py-1.5 rounded-xl bg-[var(--surface-3)] hover:bg-[var(--surface-4)] text-xs font-semibold text-[var(--foreground)] transition-all"
                  >
                    Purge Temporary Cache
                  </button>
                </div>
              </div>

              {/* About Nova Info */}
              <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] space-y-1.5">
                <div className="flex items-center gap-2">
                  <Info className="size-4 text-primary" />
                  <p className="text-sm font-bold text-[var(--foreground)]">
                    About Nova Social
                  </p>
                </div>
                <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
                  Version <strong>Nova v2.4 (Pro)</strong>. High-performance social network with real-time WebSockets, WebRTC video/photo compression, encrypted private messaging, and interactive community feeds.
                </p>
              </div>

              {/* Account Session & Sign Out */}
              <div className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[var(--foreground)]">Sign Out of Nova</p>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Log out of your active account session on this device.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLogoutModalOpen(true)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-500/15 text-red-400 hover:bg-red-500/25 border border-red-500/30 transition-all active:scale-95 flex items-center gap-2 self-start sm:self-auto cursor-pointer"
                >
                  <LogOut className="size-4" />
                  <span>Log Out</span>
                </button>
              </div>

              {/* Danger Zone: Delete Account */}
              <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/20 space-y-3">
                <div className="flex items-center gap-2 text-red-400">
                  <AlertTriangle className="size-4" />
                  <p className="text-sm font-bold">Danger Zone</p>
                </div>
                <p className="text-xs text-red-300/80 leading-relaxed">
                  Permanently delete your Nova profile, stories, messages, and uploaded photos. This action is irreversible.
                </p>
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-red-500 text-white text-xs font-bold hover:bg-red-600 transition-all active:scale-95 shadow-md shadow-red-500/20"
                >
                  Delete Account
                </button>
              </div>
            </div>
          )}

          {/* ═══════════ TAGGED POSTS ═══════════ */}
          {activeTab === "tags" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                    <Tag className="size-5 text-primary" />
                    <span>Posts You're Tagged In</span>
                  </h2>
                  <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                    Review and manage all posts where friends and creators tagged you.
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
                    {taggedPosts.length} {taggedPosts.length === 1 ? "Tagged Post" : "Tagged Posts"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLoadingTaggedPosts(true);
                      axios
                        .get(apiUrl("/api/v1/post/tagged/me"), { withCredentials: true })
                        .then((res) => {
                          if (res.data?.success) setTaggedPosts(res.data.posts || []);
                        })
                        .finally(() => setLoadingTaggedPosts(false));
                    }}
                    className="p-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                    title="Refresh tagged posts"
                  >
                    <RefreshCw className={`size-3.5 ${loadingTaggedPosts ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>

              {loadingTaggedPosts ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-8">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="p-4 rounded-2xl bg-[var(--surface-2)]/60 border border-[var(--border)] animate-pulse space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="size-10 rounded-full bg-[var(--surface-3)]" />
                        <div className="space-y-1.5 flex-1">
                          <div className="h-3.5 w-24 bg-[var(--surface-3)] rounded" />
                          <div className="h-2.5 w-16 bg-[var(--surface-3)] rounded" />
                        </div>
                      </div>
                      <div className="h-36 rounded-xl bg-[var(--surface-3)]" />
                    </div>
                  ))}
                </div>
              ) : taggedPosts.length === 0 ? (
                <div className="text-center py-16 px-4 rounded-3xl bg-[var(--surface-2)]/30 border border-dashed border-[var(--border)] space-y-3">
                  <div className="size-14 rounded-2xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center mx-auto">
                    <UserX className="size-7 stroke-[1.7]" />
                  </div>
                  <h3 className="text-base font-bold text-[var(--foreground)]">
                    No Tagged Posts Found
                  </h3>
                  <p className="text-xs text-[var(--muted-foreground)] max-w-sm mx-auto leading-relaxed">
                    You haven't been tagged in any posts yet. When people tag you in photos or videos, they will automatically appear here so you can review or remove them anytime.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {taggedPosts.map((post) => {
                    const author = post.author || {};
                    const postMedia =
                      post.media?.[0]?.url ||
                      post.image ||
                      post.media?.[0] ||
                      "";
                    const isVideo =
                      post.mediaType === "video" ||
                      post.media?.[0]?.mediaType === "video" ||
                      (typeof postMedia === "string" && postMedia.match(/\.(mp4|webm|mov)(\?.*)?$/i));

                    return (
                      <div
                        key={post._id}
                        className="group relative rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] overflow-hidden hover:border-primary/40 transition-all flex flex-col justify-between"
                      >
                        <div className="p-3.5 flex items-center justify-between border-b border-[var(--border)]/50 bg-[var(--surface)]/40">
                          <div
                            onClick={() => navigate(`/profile/${author.username || author._id}`)}
                            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                          >
                            <Avatar className="size-8 rounded-full border border-[var(--border)]">
                              <AvatarImage src={author.profilePicture} />
                              <AvatarFallback className="text-[11px] font-bold">
                                {author.username?.[0]?.toUpperCase() || "U"}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--foreground)] truncate group-hover:text-primary transition-colors">
                                {author.fullName || author.username}
                              </p>
                              <p className="text-[10px] text-[var(--muted-foreground)] truncate">
                                @{author.username}
                              </p>
                            </div>
                          </div>

                          <span className="text-[10px] text-[var(--muted-foreground)]">
                            {post.createdAt
                              ? new Date(post.createdAt).toLocaleDateString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                })
                              : ""}
                          </span>
                        </div>

                        {/* Media preview */}
                        <div
                          onClick={() =>
                            navigate("/", { state: { notificationPostId: post._id } })
                          }
                          className="relative aspect-video bg-black/40 cursor-pointer overflow-hidden flex items-center justify-center"
                        >
                          {postMedia ? (
                            isVideo ? (
                              <video
                                src={postMedia}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                muted
                                playsInline
                              />
                            ) : (
                              <img
                                src={postMedia}
                                alt="Tagged post"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                loading="lazy"
                              />
                            )
                          ) : (
                            <div className="p-4 text-center text-xs text-[var(--muted-foreground)]">
                              {post.caption || "Post content"}
                            </div>
                          )}

                          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                            <span className="text-xs text-white font-medium flex items-center gap-1.5 drop-shadow">
                              <ExternalLink className="size-3.5" />
                              View Post
                            </span>
                          </div>
                        </div>

                        {/* Caption & Actions */}
                        <div className="p-3.5 space-y-3">
                          {post.caption && (
                            <p className="text-xs text-[var(--foreground)] line-clamp-2 leading-relaxed">
                              {post.caption}
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/40">
                            <button
                              type="button"
                              onClick={() =>
                                navigate("/", { state: { notificationPostId: post._id } })
                              }
                              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <span>Open post</span>
                              <ExternalLink className="size-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setUntagConfirmModal({ open: true, post })}
                              disabled={untaggingId === post._id}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {untaggingId === post._id ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <UserX className="size-3" />
                              )}
                              <span>Remove Tag</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ═══════════ INSTALL APP (PWA) ═══════════ */}
          {activeTab === "install" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                  <Download className="size-5 text-[var(--primary)]" />
                  Install Nova App
                </h2>
                <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                  Install Nova directly on your phone or computer for a faster, native-like experience.
                </p>
              </div>

              {/* Hero Install Card */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-primary/15 via-[var(--surface-2)]/70 to-[var(--surface-2)]/40 border border-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <img
                    src="/pwa-192x192.png"
                    alt="Nova"
                    className="size-14 rounded-2xl shrink-0 ring-1 ring-white/15 shadow-lg shadow-black/30"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-[var(--foreground)]">Nova</h3>
                      {pwaInstalled && pwaUpdateAvailable ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                          <span className="size-1.5 rounded-full bg-rose-500 animate-pulse" />
                          Update Ready
                        </span>
                      ) : pwaInstalled ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          Installed
                        </span>
                      ) : pwaInstallReady ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/20 text-primary border border-primary/30">
                          Ready to Install
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                      {pwaInstalled && pwaUpdateAvailable
                        ? "A newer version of Nova is ready. Tap Update Now to refresh the app."
                        : pwaInstalled
                        ? "You are currently using the installed Nova app on this device."
                        : "Runs in its own window with instant launch, offline shell, and push alerts."}
                    </p>
                  </div>
                </div>

                {pwaInstalled && pwaUpdateAvailable ? (
                  <button
                    type="button"
                    onClick={applyPwaUpdate}
                    className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs sm:text-sm font-bold shadow-lg shadow-rose-500/25 active:scale-95 transition-all cursor-pointer"
                  >
                    <RefreshCw className="size-4" />
                    Update Now
                  </button>
                ) : pwaInstalled ? (
                  <span className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-xs font-bold">
                    <CheckCircle2 className="size-4" />
                    Already Installed
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleInstallPwa}
                    className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold shadow-lg shadow-primary/25 hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                  >
                    <Download className="size-4" />
                    {pwaInstallReady ? "Install Nova" : "How to Install"}
                  </button>
                )}
              </div>

              {/* Benefits Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    icon: Sparkles,
                    title: "Native App Feel",
                    desc: "Opens full-screen without browser address bars or tab clutter.",
                  },
                  {
                    icon: BellRing,
                    title: "Background Notifications",
                    desc: "Receive chat, like, comment, and follow alerts even when closed.",
                  },
                  {
                    icon: RefreshCw,
                    title: "Auto-Updating",
                    desc: "Always stays up to date automatically whenever new features ship.",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Lightweight & Safe",
                    desc: "No app store download needed — tiny storage footprint over HTTPS.",
                  },
                ].map((feature) => {
                  const FeatureIcon = feature.icon;
                  return (
                    <div
                      key={feature.title}
                      className="p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)] flex items-start gap-3"
                    >
                      <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <FeatureIcon className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--foreground)]">{feature.title}</p>
                        <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5 leading-relaxed">
                          {feature.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Device Instructions */}
              {!pwaInstalled && (
                <div className="p-4 rounded-2xl bg-[var(--surface-2)]/40 border border-[var(--border)] space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Manual Install Guide
                  </p>
                  <div className="space-y-2 text-xs text-[var(--muted-foreground)] leading-relaxed">
                    <p>
                      <span className="font-semibold text-[var(--foreground)]">Android / Chrome / Edge / Brave:</span>{" "}
                      Click the <span className="text-[var(--foreground)] font-medium">Install Nova</span> button above, or open the browser menu and select <span className="text-[var(--foreground)] font-medium">Install app</span> / <span className="text-[var(--foreground)] font-medium">Add to Home screen</span>.
                    </p>
                    <p>
                      <span className="font-semibold text-[var(--foreground)]">iPhone / iPad (Safari):</span>{" "}
                      Tap the <span className="text-[var(--foreground)] font-medium">Share</span> button at the bottom, then choose <span className="text-[var(--foreground)] font-medium">Add to Home Screen</span>.
                    </p>
                  </div>
                </div>
              )}

              {/* Quick shortcut to Notifications tab */}
              <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[var(--surface-2)]/50 border border-[var(--border)]">
                <div>
                  <p className="text-xs font-bold text-[var(--foreground)]">
                    Want push alerts when Nova is closed?
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Enable Background Push Notifications in the Notifications tab.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("notifications")}
                  className="shrink-0 px-3.5 py-2 rounded-xl bg-primary/15 hover:bg-primary/25 text-primary text-xs font-semibold transition-all active:scale-95 cursor-pointer"
                >
                  Open Alerts
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Password Verification Modal to Unlock Profile Edit */}
      <Dialog open={unlockModalOpen} onOpenChange={setUnlockModalOpen}>
        <DialogContent className="max-w-md bg-[var(--surface)] border-[var(--border)] text-[var(--foreground)] p-6 rounded-3xl shadow-2xl">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30 flex items-center justify-center shrink-0">
                <Lock className="size-5" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-lg font-bold text-[var(--foreground)]">
                  Verify Your Password
                </DialogTitle>
                <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                  Confirm your identity to unlock and edit your profile info.
                </p>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleVerifyPasswordToEdit} className="space-y-4 pt-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[var(--foreground)]">Current Password</Label>
              <div className="relative">
                <Input
                  type={showUnlockPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={unlockPassword}
                  onChange={(e) => setUnlockPassword(e.target.value)}
                  className="bg-[var(--surface-2)] pr-10"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => setShowUnlockPassword(!showUnlockPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                >
                  {showUnlockPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setUnlockModalOpen(false);
                  setUnlockPassword("");
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--foreground)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={unlockLoading || !unlockPassword.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-primary text-primary-foreground hover:brightness-110 active:scale-95 transition-all shadow-md shadow-primary/20 flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {unlockLoading ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                <span>Verify & Edit</span>
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent className="max-w-md bg-[var(--surface)] border-[var(--border)] text-[var(--foreground)]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-red-400 flex items-center gap-2">
              <AlertTriangle className="size-5" />
              Delete Your Nova Account?
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleDeleteAccount} className="space-y-4 pt-2">
            <p className="text-xs text-[var(--muted-foreground)]">
              Please enter your current account password to confirm permanent deletion.
            </p>
            <Input
              type="password"
              placeholder="Enter your password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              className="bg-[var(--surface-2)]"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deletingAccount || !deletePassword.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-500 text-white hover:bg-red-600 disabled:opacity-50 flex items-center gap-1.5"
              >
                {deletingAccount && <Loader2 className="size-3.5 animate-spin" />}
                Confirm Delete
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Log Out Confirmation Dialog */}
      <Dialog open={logoutModalOpen} onOpenChange={setLogoutModalOpen}>
        <DialogContent className="max-w-sm bg-[var(--surface)] border-[var(--border)] text-[var(--foreground)] p-6 rounded-3xl shadow-2xl">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-2xl bg-red-500/20 text-red-400 ring-1 ring-red-500/30 flex items-center justify-center shrink-0">
                <LogOut className="size-5" />
              </div>
              <DialogTitle className="text-base sm:text-lg font-bold text-[var(--foreground)]">
                Log Out of Nova?
              </DialogTitle>
            </div>
          </DialogHeader>

          <p className="text-xs text-[var(--muted-foreground)] pt-2 leading-relaxed">
            Are you sure you want to log out? You will need to log back in to access your messages, stories, and community feed.
          </p>

          <div className="flex items-center justify-end gap-2 pt-4">
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => setLogoutModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--foreground)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors flex items-center gap-1.5 shadow-lg shadow-red-600/20 cursor-pointer disabled:opacity-50"
            >
              {loggingOut ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
              <span>Log Out</span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Untag Confirmation Dialog */}
      <Dialog
        open={untagConfirmModal.open}
        onOpenChange={(v) =>
          setUntagConfirmModal((prev) => ({ ...prev, open: v }))
        }
      >
        <DialogContent className="max-w-[380px] bg-[var(--surface)] border-[var(--border)] text-[var(--foreground)] p-6 rounded-3xl shadow-2xl">
          <DialogHeader>
            <div className="size-11 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center mb-2">
              <UserX className="size-5" />
            </div>
            <DialogTitle className="text-base font-bold text-[var(--foreground)]">
              Remove tag from post?
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-[var(--muted-foreground)] leading-relaxed mt-1">
            You will be removed from this post's tagged users. The post will no longer tag your profile and will be removed from this list.
          </p>
          <div className="flex items-center justify-end gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => setUntagConfirmModal({ open: false, post: null })}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--foreground)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={Boolean(untaggingId)}
              onClick={() => handleRemoveTag(untagConfirmModal.post?._id)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 active:scale-95 text-white shadow-md transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {untaggingId ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Removing…</span>
                </>
              ) : (
                "Remove Tag"
              )}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SettingsPage;
