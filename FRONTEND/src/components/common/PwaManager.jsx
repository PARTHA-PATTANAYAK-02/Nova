import React, { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { Download, RefreshCw, Share, X } from "lucide-react";
import { isIosDevice, isStandaloneApp } from "@/lib/pushNotifications";

const DISMISS_KEY = "nova_pwa_install_dismissed_at";
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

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

const isRecentlyDismissed = () => {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
};

const PwaManager = () => {
  const [installReady, setInstallReady] = useState(canPromptInstall);
  const [installed, setInstalled] = useState(isStandaloneApp);
  const [bannerDismissed, setBannerDismissed] = useState(isRecentlyDismissed);
  const [showIosHint, setShowIosHint] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);

  const [swRegistration, setSwRegistration] = useState(null);

  useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      setSwRegistration(registration);
      // Immediately check for a newer deployment when the app opens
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
    if (!swRegistration) return undefined;

    const checkUpdate = () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      swRegistration.update().catch(() => {});
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") checkUpdate();
    };

    const intervalId = window.setInterval(checkUpdate, 15 * 60 * 1000);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", checkUpdate);
    window.addEventListener("pageshow", checkUpdate);
    window.addEventListener("online", checkUpdate);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", checkUpdate);
      window.removeEventListener("pageshow", checkUpdate);
      window.removeEventListener("online", checkUpdate);
    };
  }, [swRegistration]);

  // When a newer Service Worker takes control of an already-loaded PWA window,
  // auto-reload safely (or show a Refresh pill if the user is actively typing).
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return undefined;
    }

    const hadController = Boolean(navigator.serviceWorker.controller);
    let handled = false;

    const isUserTyping = () => {
      const el = document.activeElement;
      if (!el) return false;
      const tag = el.tagName?.toLowerCase();
      return tag === "input" || tag === "textarea" || el.isContentEditable;
    };

    const handleControllerChange = () => {
      if (!hadController || handled) return;
      handled = true;

      if (isUserTyping()) {
        setUpdateReady(true);
        return;
      }

      // Guard against accidental reload loops across rapid SW swaps
      try {
        const lastReload = Number(sessionStorage.getItem("nova_sw_reloaded_at") || 0);
        if (Date.now() - lastReload < 15000) {
          setUpdateReady(true);
          return;
        }
        sessionStorage.setItem("nova_sw_reloaded_at", String(Date.now()));
      } catch {
        // Ignore sessionStorage errors
      }

      window.setTimeout(() => {
        window.location.reload();
      }, 150);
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

  return (
    <>
      {/* Shown when an update activates while user is actively typing */}
      {updateReady && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[9998] animate-in fade-in slide-in-from-top-3 duration-200"
        >
          <div className="flex items-center gap-2.5 pl-3.5 pr-2 py-2 rounded-full bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--primary)]/40 shadow-2xl shadow-black/40">
            <span className="text-xs font-semibold text-[var(--foreground)] whitespace-nowrap">
              New Nova update ready
            </span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="size-3" />
              Refresh
            </button>
          </div>
        </div>
      )}

      {/* Subtle install prompt (Android / Chrome / Edge) */}
      {!installed && !bannerDismissed && installReady && (
        <div
          role="region"
          aria-label="Install Nova app"
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-5 right-4 left-4 md:left-auto z-[9997] md:w-full md:max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-300"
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
      {!installed && !bannerDismissed && !installReady && showIosHint && (
        <div
          role="region"
          aria-label="Add Nova to Home Screen"
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] left-4 right-4 z-[9997] animate-in fade-in slide-in-from-bottom-4 duration-300"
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
