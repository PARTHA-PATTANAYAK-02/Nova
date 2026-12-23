import { Toaster as Sonner, toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  XCircle,
} from "lucide-react";
import "./sonner-nova.css";

// Global anti-spam deduplication: prevents stacking identical toasts when a user
// clicks the same action repeatedly (updates the active toast in place or skips rapid spam).
const DEDUP_COOLDOWN_MS = 1400;
const recentToastMap = new Map();
let dedupInstalled = false;

function getMessageKey(type, message) {
  if (typeof message === "string" || typeof message === "number") {
    return `${type}:${String(message).trim().toLowerCase()}`;
  }
  return null;
}

function installToastDedup() {
  if (dedupInstalled || typeof window === "undefined") return;
  dedupInstalled = true;

  const methods = ["success", "error", "info", "warning", "message", "loading"];

  methods.forEach((method) => {
    const original = toast[method];
    if (typeof original !== "function") return;

    toast[method] = (message, data = {}) => {
      // Respect explicit caller-provided IDs untouched
      if (data && data.id !== undefined) {
        return original.call(toast, message, data);
      }

      const key = getMessageKey(method, message);
      if (!key) {
        return original.call(toast, message, data);
      }

      const now = Date.now();
      const lastTs = recentToastMap.get(key) || 0;

      // Ignore rapid identical spam clicks within cooldown window
      if (method !== "loading" && now - lastTs < DEDUP_COOLDOWN_MS) {
        return `nova-dedup-${key}`;
      }

      recentToastMap.set(key, now);

      // Periodic light cleanup
      if (recentToastMap.size > 60) {
        for (const [k, ts] of recentToastMap.entries()) {
          if (now - ts > 10000) recentToastMap.delete(k);
        }
      }

      return original.call(toast, message, {
        ...data,
        id: `nova-dedup-${key}`,
      });
    };
  });
}

installToastDedup();

const Toaster = ({ ...props }) => {
  return (
    <Sonner
      className="toaster group"
      position="top-center"
      expand={false}
      visibleToasts={2}
      duration={2800}
      gap={8}
      icons={{
        success: <CheckCircle2 strokeWidth={2.4} />,
        error: <XCircle strokeWidth={2.4} />,
        info: <Info strokeWidth={2.4} />,
        warning: <AlertTriangle strokeWidth={2.4} />,
        loading: <Loader2 className="animate-spin" strokeWidth={2.4} />,
      }}
      toastOptions={{
        classNames: {
          toast: "group toast nova-toast",
          actionButton:
            "!bg-[var(--primary)] !text-[var(--primary-foreground)] !rounded-full !text-[11px] !font-semibold hover:!brightness-105",
          cancelButton:
            "!bg-[var(--surface-2)] !text-[var(--foreground)] !rounded-full !text-[11px] !font-medium",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
