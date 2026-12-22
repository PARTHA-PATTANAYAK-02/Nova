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

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Check for new deployments every 30 minutes
      setInterval(() => {
        if (typeof navigator !== "undefined" && !navigator.onLine) return;
        registration.update().catch(() => {});
      }, 30 * 60 * 1000);
    },
    onRegisterError(error) {
      console.error("[PWA] Service worker registration failed:", error);
    },
  });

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
      {/* New version update prompt */}
      {needRefresh && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-5 right-4 left-4 md:left-auto z-[9998] md:w-full md:max-w-sm animate-in fade-in slide-in-from-bottom-4 duration-300"
        >
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--primary)]/40 shadow-2xl shadow-black/30">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                <RefreshCw className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--foreground)] truncate">
                  Update available
                </p>
                <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                  A newer version of Nova is ready.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => updateServiceWorker(true)}
                className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-bold hover:brightness-110 active:scale-95 transition-all cursor-pointer"
              >
                Update
              </button>
              <button
                type="button"
                aria-label="Dismiss update notice"
                onClick={() => setNeedRefresh(false)}
                className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle install prompt (Android / Chrome / Edge) */}
      {!needRefresh && !installed && !bannerDismissed && installReady && (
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
      {!needRefresh && !installed && !bannerDismissed && !installReady && showIosHint && (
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
