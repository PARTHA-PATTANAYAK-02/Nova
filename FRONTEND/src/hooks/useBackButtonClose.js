import { useEffect, useRef } from "react";

// Global LIFO stack of currently open popups/modals/overlays.
// Guarantees Android hardware/gesture Back closes only the topmost overlay
// instead of navigating away from the current page.
const modalStack = [];
let nextModalId = 1;
let pendingSelfBacks = 0;
let listenerAttached = false;

const handlePopState = () => {
  if (pendingSelfBacks > 0) {
    pendingSelfBacks -= 1;
    return;
  }

  if (modalStack.length === 0) return;

  const topEntry = modalStack.pop();
  if (!topEntry) return;
  topEntry.closedByPop = true;

  try {
    topEntry.onCloseRef.current?.();
  } catch (error) {
    console.error("[useBackButtonClose] Error closing modal:", error);
  }
};

const ensureListener = () => {
  if (listenerAttached || typeof window === "undefined") return;
  window.addEventListener("popstate", handlePopState);
  listenerAttached = true;
};

/**
 * Registers an open modal/dialog/overlay with browser history so pressing the
 * mobile Back button (or gesture) closes the overlay cleanly instead of
 * navigating back to the previous route.
 */
export const useBackButtonClose = (open, onClose) => {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || typeof window === "undefined") return undefined;

    ensureListener();

    const id = nextModalId++;
    const entry = {
      id,
      onCloseRef,
      closedByPop: false,
    };

    modalStack.push(entry);

    // Preserve React Router's history.state (idx, key, usr) so routing stays in sync.
    const nextState = {
      ...(window.history.state && typeof window.history.state === "object"
        ? window.history.state
        : {}),
      __novaModalId: id,
    };
    window.history.pushState(nextState, "");

    return () => {
      if (entry.closedByPop) return;

      const idx = modalStack.indexOf(entry);
      if (idx !== -1) {
        modalStack.splice(idx, 1);
      }

      // Defer check by one macrotask so in-modal <Link> navigations replace
      // history.state first and we never accidentally call history.back() on them.
      setTimeout(() => {
        if (window.history.state?.__novaModalId === id) {
          pendingSelfBacks += 1;
          window.history.back();
        }
      }, 0);
    };
  }, [open]);
};

export const BackButtonCloseOnMount = ({ onClose }) => {
  useBackButtonClose(true, onClose);
  return null;
};

export default useBackButtonClose;
