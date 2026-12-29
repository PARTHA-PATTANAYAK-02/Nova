import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useRegisterSW } from "virtual:pwa-register/react";
import { BellRing, Download, Loader2, RefreshCw, Share, X } from "lucide-react";
import { toast } from "sonner";
import {
  isBrowserNotificationSupported,
  isIosDevice,
  isPushOptedOut,
  isStandaloneApp,
  requestNotificationAccess,
  syncPushSubscriptionIfGranted,
} from "@/lib/pushNotifications";

const DISMISS_KEY = "nova_pwa_install_dismissed_at";
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const PUSH_PROMPT_DISMISS_KEY = "nova_push_prompt_dismissed_at";
const PUSH_PROMPT_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

// Shared deferred prompt so SettingsPage and PwaManager can both trigger install
let deferredInstallPrompt = null;
const installListeners = new Set();

const notifyInstallListeners = () => {
  installListeners.forEach((fn) => fn());
};

export const canPromptInstall = () => Boolean(deferredInstallPrompt);

export const triggerInstallPrompt = async () => {
  if (!deferredInstallPrompt) return "unavailable";
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  notifyInstallListeners();
  return choice?.outcome || "dismissed";
};

export const subscribePwaInstallChange = (callback) => {
  installListeners.add(callback);
  return () => installListeners.delete(callback);
};

// Shared reactive update flag — ONLY ever becomes true inside the installed PWA app
// (isStandaloneApp() === true). Regular browser tabs update on normal refresh.
let pwaUpdateAvailable = false;
let activeSwRegistration = null;
const updateListeners = new Set();

const notifyUpdateListeners = () => {
  updateListeners.forEach((fn) => fn());
};

const setPwaUpdateAvailable = (next) => {
  if (!isStandaloneApp()) return;
  const val = Boolean(next);
  if (pwaUpdateAvailable === val) return;
  pwaUpdateAvailable = val;
  notifyUpdateListeners();
};

export const getPwaUpdateSnapshot = () =>
  isStandaloneApp() ? pwaUpdateAvailable : false;

export const subscribePwaUpdate = (callback) => {
  updateListeners.add(callback);
  return () => updateListeners.delete(callback);
};

export const applyPwaUpdate = () => {
  try {
    if (activeSwRegistration?.waiting) {
      activeSwRegistration.waiting.postMessage({ type: "SKIP_WAITING" });
    }
  } catch {
    // Fallback straight to reload
  }
  setPwaUpdateAvailable(false);
  window.location.reload();
};

const isRecentlyDismissed = () => {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
};

const isPushPromptRecentlyDismissed = () => {
  try {
    const raw = localStorage.getItem(PUSH_PROMPT_DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < PUSH_PROMPT_COOLDOWN_MS;
  } catch {
    return false;
  }
};

const PwaManager = () => {
  const user = useSelector((state) => state.auth?.user);
  const [installReady, setInstallReady] = useState(canPromptInstall);
  const [installed, setInstalled] = useState(isStandaloneApp);
  const [bannerDismissed, setBannerDismissed] = useState(isRecentlyDismissed);
  const [showIosHint, setShowIosHint] = useState(false);
  const [updateReady, setUpdateReady] = useState(getPwaUpdateSnapshot);
  const [updatePillDismissed, setUpdatePillDismissed] = useState(false);
  const [showPushPrompt, setShowPushPrompt] = useState(false);
  const [pushPromptBusy, setPushPromptBusy] = useState(false);

  const [swRegistration, setSwRegistration] = useState(null);

  useEffect(() => {
    return subscribePwaUpdate(() => {
      const available = getPwaUpdateSnapshot();
      setUpdateReady(available);
      if (available) setUpdatePillDismissed(false);
    });
  }, []);

  useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      activeSwRegistration = registration;
      setSwRegistration(registration);
      // Only the installed PWA needs proactive update checks; browser tabs
      // naturally pick up a deployment on their next normal refresh.
      if (!isStandaloneApp()) return;

      if (registration.waiting) {
        setPwaUpdateAvailable(true);
      }

      if (typeof navigator === "undefined" || navigator.onLine) {
        registration.update().catch(() => {});
      }
    },
    onRegisterError(error) {
      console.error("[PWA] Service worker registration failed:", error);
    },
  });

  // Periodically and on app resume, check for new Service Worker builds (with proper cleanup)
  useEffect(() => {
    if (!swRegistration || !isStandaloneApp()) return undefined;

    const handleUpdateFound = () => {
      const installing = swRegistration.installing;
      if (!installing) return;
      const handleStateChange = () => {
        if (
          installing.state === "installed" &&
          typeof navigator !== "undefined" &&
          navigator.serviceWorker?.controller
        ) {
          setPwaUpdateAvailable(true);
        }
      };
      installing.addEventListener("statechange", handleStateChange);
    };

    const checkUpdate = () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      if (swRegistration.waiting) {
        setPwaUpdateAvailable(true);
        return;
      }
      swRegistration.update().catch(() => {});
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") checkUpdate();
    };

    const intervalId = window.setInterval(checkUpdate, 60 * 60 * 1000);
    swRegistration.addEventListener("updatefound", handleUpdateFound);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", checkUpdate);
    window.addEventListener("pageshow", checkUpdate);
    window.addEventListener("online", checkUpdate);

    return () => {
      window.clearInterval(intervalId);
      swRegistration.removeEventListener("updatefound", handleUpdateFound);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", checkUpdate);
      window.removeEventListener("pageshow", checkUpdate);
      window.removeEventListener("online", checkUpdate);
    };
  }, [swRegistration]);

  // Show the update indicator (red dot + pill) ONLY in the installed PWA when a
  // newer Service Worker takes control — without unexpectedly losing scroll/drafts.
  // Regular browser tabs pick up the current deployment on a normal refresh.
  useEffect(() => {
    if (
      !isStandaloneApp() ||
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return undefined;
    }

    const hadController = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      if (!hadController) return;
      setPwaUpdateAvailable(true);
    };

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
    };
  }, []);

  useEffect(() => {
    const handleBeforeInstall = (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      setInstallReady(true);
      notifyInstallListeners();
    };

    const handleAppInstalled = () => {
      deferredInstallPrompt = null;
      setInstallReady(false);
      setInstalled(true);
      setShowIosHint(false);
      notifyInstallListeners();
    };

    const unsubscribe = subscribePwaInstallChange(() => {
      setInstallReady(canPromptInstall());
    });

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    // Show a subtle one-time hint on iOS Safari if not installed yet
    if (isIosDevice() && !isStandaloneApp() && !isRecentlyDismissed()) {
      const timer = setTimeout(() => setShowIosHint(true), 4500);
      return () => {
        clearTimeout(timer);
        unsubscribe();
        window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
        window.removeEventListener("appinstalled", handleAppInstalled);
      };
    }

    return () => {
      unsubscribe();
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // Auto-sync Web Push subscription for logged-in users who already granted permission,
  // and proactively prompt for notification permission on both mobile and desktop
  // (like Facebook/Instagram) instead of hiding the toggle inside Settings.
  useEffect(() => {
    if (!user?._id || !isBrowserNotificationSupported() || isPushOptedOut()) {
      setShowPushPrompt(false);
      return undefined;
    }

    if (Notification.permission === "granted") {
      setShowPushPrompt(false);
      syncPushSubscriptionIfGranted().catch(() => {});
      return undefined;
    }

    if (Notification.permission !== "default" || isPushPromptRecentlyDismissed()) {
      setShowPushPrompt(false);
      return undefined;
    }

    // On iOS Safari web (not added to Home Screen), Web Push isn't allowed yet —
    // let the iOS Add to Home Screen hint show first.
    if (isIosDevice() && !isStandaloneApp()) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      if (Notification.permission === "default" && !isPushOptedOut()) {
        setShowPushPrompt(true);
      }
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [user?._id]);

  const dismissPushPrompt = () => {
    setShowPushPrompt(false);
    try {
      localStorage.setItem(PUSH_PROMPT_DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleAllowNotifications = async () => {
    if (pushPromptBusy) return;
    setPushPromptBusy(true);
    try {
      const result = await requestNotificationAccess();
      setShowPushPrompt(false);
      if (result.subscribed) {
        toast.success("Notifications enabled! Alerts will arrive even when Nova is closed.");
      } else if (result.reason === "not_configured") {
        toast.success("Tab alerts enabled! Add VAPID keys on the server for closed-app push.");
      } else {
        toast.success("Notifications enabled!");
      }
    } catch (err) {
      setShowPushPrompt(false);
      toast.error(err?.message || "Unable to enable notifications.");
      try {
        localStorage.setItem(PUSH_PROMPT_DISMISS_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors
      }
    } finally {
      setPushPromptBusy(false);
    }
  };

  const dismissInstallBanner = () => {
    setBannerDismissed(true);
    setShowIosHint(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    const outcome = await triggerInstallPrompt();
    if (outcome === "accepted") {
      setInstalled(true);
    } else {
      dismissInstallBanner();
    }
  };

  const installBannerVisible = !installed && !bannerDismissed && installReady;
  const iosHintVisible = !installed && !bannerDismissed && !installReady && showIosHint;

  return (
    <>
      {/* App-only update pill (red dot stays on Settings/Menu even if dismissed) */}
      {installed && updateReady && !updatePillDismissed && (
        <div
          role="status"
          aria-live="polite"
          className="nova-hide-on-keyboard fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[9998] max-w-[calc(100%-1.5rem)] animate-in fade-in slide-in-from-top-3 duration-200"
        >
          <div className="flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-full bg-[var(--surface)]/95 backdrop-blur-xl border border-rose-500/40 shadow-2xl shadow-black/40">
            <span className="size-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
            <span className="text-xs font-semibold text-[var(--foreground)] whitespace-nowrap">
              Update ready
            </span>
            <button
              type="button"
              onClick={applyPwaUpdate}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="size-3" />
              Update
            </button>
            <button
              type="button"
              aria-label="Hide update notice"
              onClick={() => setUpdatePillDismissed(true)}
              className="p-1 rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Proactive Facebook-style notification permission prompt (mobile & desktop) */}
      {showPushPrompt && !installBannerVisible && !iosHintVisible && (
        <div
          role="dialog"
          aria-label="Enable Nova notifications"
          className="nova-hide-on-keyboard fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-5 right-4 left-4 md:left-auto z-[9997] md:w-full md:max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--primary)]/30 shadow-2xl shadow-black/35">
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-9 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                <BellRing className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--foreground)] truncate">
                  Turn on notifications
                </p>
                <p className="text-[11px] text-[var(--muted-foreground)] leading-snug">
                  Get messages &amp; alerts in other tabs or when Nova is closed.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={pushPromptBusy}
                onClick={handleAllowNotifications}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
              >
                {pushPromptBusy ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  "Allow"
                )}
              </button>
              <button
                type="button"
                aria-label="Not now"
                onClick={dismissPushPrompt}
                className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle install prompt (Android / Chrome / Edge) */}
      {installBannerVisible && (
        <div
          role="region"
          aria-label="Install Nova app"
          className="nova-hide-on-keyboard fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-5 right-4 left-4 md:left-auto z-[9997] md:w-full md:max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--border)] shadow-2xl shadow-black/30">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="Nova"
                className="size-9 rounded-xl shrink-0 ring-1 ring-white/10"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--foreground)] truncate">
                  Install Nova
                </p>
                <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                  Faster access & background alerts
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer"
              >
                <Download className="size-3.5" />
                Install
              </button>
              <button
                type="button"
                aria-label="Dismiss install banner"
                onClick={dismissInstallBanner}
                className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iOS Safari Add to Home Screen hint */}
      {iosHintVisible && (
        <div
          role="region"
          aria-label="Add Nova to Home Screen"
          className="nova-hide-on-keyboard fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] left-4 right-4 z-[9997] animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--border)] shadow-2xl shadow-black/30">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/apple-touch-icon.png"
                alt="Nova"
                className="size-9 rounded-xl shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--foreground)]">
                  Install Nova on iPhone
                </p>
                <p className="text-[11px] text-[var(--muted-foreground)] flex items-center gap-1 flex-wrap">
                  Tap <Share className="size-3 inline text-[var(--primary)]" /> then{" "}
                  <span className="font-semibold text-[var(--foreground)]">
                    Add to Home Screen
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss iOS install hint"
              onClick={dismissInstallBanner}
              className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer shrink-0"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default PwaManager;
