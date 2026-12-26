import axios from "axios";
import { apiUrl } from "@/lib/api";

let snapshot = { readyCapsules: 0, pendingAsks: 0 };
const listeners = new Set();
let inFlight = null;
let lastFetchedAt = 0;

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeActivityBadges(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getActivityBadgesSnapshot() {
  return snapshot;
}

export function setActivityBadgesPartial(partial = {}) {
  const next = {
    readyCapsules:
      typeof partial.readyCapsules === "number"
        ? Math.max(0, partial.readyCapsules)
        : snapshot.readyCapsules,
    pendingAsks:
      typeof partial.pendingAsks === "number"
        ? Math.max(0, partial.pendingAsks)
        : snapshot.pendingAsks,
  };
  if (
    next.readyCapsules !== snapshot.readyCapsules ||
    next.pendingAsks !== snapshot.pendingAsks
  ) {
    snapshot = next;
    emit();
  }
}

export function refreshActivityBadges(force = false) {
  if (!force && Date.now() - lastFetchedAt < 15000 && inFlight === null && lastFetchedAt > 0) {
    return Promise.resolve(snapshot);
  }
  if (inFlight) return inFlight;

  inFlight = axios
    .get(apiUrl("/api/v1/user/activity-badges"), { withCredentials: true })
    .then((res) => {
      if (res.data?.success) {
        lastFetchedAt = Date.now();
        setActivityBadgesPartial({
          readyCapsules: Number(res.data.readyCapsules || 0),
          pendingAsks: Number(res.data.pendingAsks || 0),
        });
      }
      return snapshot;
    })
    .catch(() => snapshot)
    .finally(() => {
      inFlight = null;
    });

  return inFlight;
}

export function resetActivityBadges() {
  lastFetchedAt = 0;
  snapshot = { readyCapsules: 0, pendingAsks: 0 };
  emit();
}
