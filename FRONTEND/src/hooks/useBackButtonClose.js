import { useEffect, useRef } from "react";

// Global LIFO stack of currently open popups/modals/overlays.
// Guarantees Android hardware/gesture Back closes only the topmost overlay
// instead of navigating away from the current page.
const modalStack = [];
let nextModalId = 1;
let pendingSelfBacks = 0;
let listenerAttached = false;

let lastInputBlurAt = 0;

/**
 * Synchronously blurs any focused input/textarea/select/contentEditable so
 * mobile browsers (especially iOS Safari & Android Chrome) always dismiss the
 * virtual keyboard before a modal/drawer/route unmounts the element.
 */
export const dismissActiveInput = (containerEl) => {
  if (typeof document === "undefined") return false;
  let blurred = false;
  const active = document.activeElement;
  if (active && typeof active.blur === "function") {
    const tag = active.tagName?.toLowerCase();
    const isEditable =
      tag === "input" ||
      tag === "textarea" ||
      tag === "select" ||
      active.isContentEditable;
    if (isEditable && (!containerEl || containerEl.contains(active))) {
      active.blur();
      lastInputBlurAt = Date.now();
      blurred = true;
      // If a browser/WebView ignored synchronous blur, emit focusout safely
      if (document.activeElement === active) {
        try {
          active.dispatchEvent(new FocusEvent("blur", { bubbles: false }));
          active.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        } catch {
          // Ignore environments without FocusEvent constructor
        }
      }
    }
  }
  // Explicitly hide Android Chromium virtual keyboard when supported
  try {
    if (typeof navigator !== "undefined" && navigator.virtualKeyboard?.hide) {
      navigator.virtualKeyboard.hide();
    }
  } catch {
    // Ignore unsupported environments
  }
  return blurred;
};

export const wasInputRecentlyBlurred = (windowMs = 150) =>
  Date.now() - lastInputBlurAt < windowMs;

const handlePopState = () => {
  if (pendingSelfBacks > 0) {
    pendingSelfBacks -= 1;
    return;
  }

  if (modalStack.length === 0) return;

  const topEntry = modalStack.pop();
  if (!topEntry) return;
  topEntry.closedByPop = true;

  dismissActiveInput();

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
let bodyLockCount = 0;
let prevHtmlOverflow = "";
let prevBodyOverflow = "";
let prevHtmlOverscroll = "";
let prevBodyOverscroll = "";

/**
 * Ref-counted scroll lock for custom portal modals so background feeds never
 * scroll or bounce behind open popups on mobile or desktop.
 */
export const useBodyScrollLock = (locked) => {
  useEffect(() => {
    if (!locked || typeof document === "undefined") return undefined;

    const html = document.documentElement;
    const body = document.body;

    if (bodyLockCount === 0) {
      prevHtmlOverflow = html.style.overflow;
      prevBodyOverflow = body.style.overflow;
      prevHtmlOverscroll = html.style.overscrollBehavior;
      prevBodyOverscroll = body.style.overscrollBehavior;

      html.style.overflow = "hidden";
      body.style.overflow = "hidden";
      html.style.overscrollBehavior = "none";
      body.style.overscrollBehavior = "none";
    }
    bodyLockCount += 1;

    return () => {
      bodyLockCount = Math.max(0, bodyLockCount - 1);
      if (bodyLockCount === 0) {
        html.style.overflow = prevHtmlOverflow;
        body.style.overflow = prevBodyOverflow;
        html.style.overscrollBehavior = prevHtmlOverscroll;
        body.style.overscrollBehavior = prevBodyOverscroll;
      }
    };
  }, [locked]);
};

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
      dismissActiveInput();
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
