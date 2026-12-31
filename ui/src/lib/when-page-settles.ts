import type { QueryClient } from "@tanstack/react-query";

const IDLE_TIMEOUT_MS = 2_000;

/**
 * Run `start` once the page has painted, the tab is visible, no query is
 * fetching (the page's own reads have finished) and the browser is idle.
 * Returns a cancel function.
 */
export function whenPageSettles(queryClient: QueryClient, start: () => void) {
  const cleanups = new Set<() => void>();
  const add = (cleanup: () => void) => cleanups.add(cleanup);
  let done = false;
  const clearCleanups = () => {
    for (const cleanup of cleanups) cleanup();
    cleanups.clear();
  };
  const cancel = () => {
    done = true;
    clearCleanups();
  };
  const afterTwoFrames = (next: () => void) => {
    if (done) return;
    clearCleanups();
    let second: number | undefined;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(next);
    });
    add(() => {
      window.cancelAnimationFrame(first);
      if (second !== undefined) window.cancelAnimationFrame(second);
    });
  };
  const step = () => {
    if (done) return;
    clearCleanups();
    if (document.visibilityState !== "visible") {
      const onVisible = () => {
        if (document.visibilityState === "visible") afterTwoFrames(step);
      };
      document.addEventListener("visibilitychange", onVisible);
      add(() => document.removeEventListener("visibilitychange", onVisible));
      return;
    }
    if (queryClient.isFetching() > 0) {
      add(queryClient.getQueryCache().subscribe(() => {
        // Wait two frames after queries drain so React can commit and paint
        // newly loaded page sections (and register their warmup sources) before
        // idle work fires.
        if (queryClient.isFetching() === 0) afterTwoFrames(step);
      }));
      return;
    }
    const run = () => {
      if (done) return;
      // Something started while waiting for idle time: wait for it as well.
      if (document.visibilityState !== "visible" || queryClient.isFetching() > 0) {
        step();
        return;
      }
      done = true;
      cleanups.clear();
      start();
    };
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
      add(() => window.cancelIdleCallback(handle));
    } else {
      const handle = window.setTimeout(run, 200);
      add(() => window.clearTimeout(handle));
    }
  };
  // Two frames: the page's primary content has painted.
  afterTwoFrames(step);
  return cancel;
}

/** Engagement signals that mean the user is about to use a lazy overlay. */
export const WARMUP_INTENT_EVENTS = [
  "pointerdown",
  "pointermove",
  "keydown",
  "touchstart",
  "wheel",
  "scroll",
] as const;

// --- Sticky user-intent latch ------------------------------------------------
// Background speculative warmups must not fire on idle views. One passive
// capture records the first user intent event of the page session; it is
// attached at module load so interactions that led the user here (a sidebar
// click that navigated to the view, for one) count as engagement. The latch
// stays open for the rest of the page session and the capture detaches after
// the first event.

let userIntentSeen = false;
let userIntentCaptureAttached = false;
const userIntentWaiters = new Set<() => void>();

function onUserIntentEvent(event: Event) {
  if (userIntentSeen) return;
  // A pointermove with a zero movement delta is a browser position
  // re-dispatch (headless cursor normalization at 0,0), not user movement.
  const pointer = event as PointerEvent;
  if (pointer.type === "pointermove" && pointer.movementX === 0 && pointer.movementY === 0) return;
  userIntentSeen = true;
  detachUserIntentCapture();
  const waiters = Array.from(userIntentWaiters);
  userIntentWaiters.clear();
  for (const waiter of waiters) waiter();
}

function attachUserIntentCapture() {
  if (userIntentCaptureAttached || typeof window === "undefined") return;
  userIntentCaptureAttached = true;
  for (const type of WARMUP_INTENT_EVENTS) {
    window.addEventListener(type, onUserIntentEvent, { passive: true, capture: true });
  }
}

function detachUserIntentCapture() {
  if (!userIntentCaptureAttached) return;
  userIntentCaptureAttached = false;
  for (const type of WARMUP_INTENT_EVENTS) {
    window.removeEventListener(type, onUserIntentEvent, { capture: true });
  }
}

attachUserIntentCapture();

/** Whether any user intent event has fired in this page session. */
export function hasUserIntent() {
  return userIntentSeen;
}

/**
 * Run `start` when user intent is observed; immediately if it already was.
 * Returns a cancel function.
 */
export function whenUserIntent(start: () => void): () => void {
  if (userIntentSeen) {
    start();
    return () => {};
  }
  attachUserIntentCapture();
  userIntentWaiters.add(start);
  return () => {
    userIntentWaiters.delete(start);
  };
}

/** Test seam: clear the latch and re-arm the capture. */
export function resetUserIntentForTest() {
  userIntentSeen = false;
  userIntentWaiters.clear();
  detachUserIntentCapture();
  attachUserIntentCapture();
}

/**
 * Run `start` once the page has settled AND the user has shown intent to
 * interact (`events` caught on `target`). Both conditions are required, in
 * either order: an early interaction waits for settle, and a settled idle page
 * waits for interaction. Returns a cancel function.
 */
export function whenPageSettlesOnIntent(
  queryClient: QueryClient,
  start: () => void,
  options: { events?: readonly string[]; target?: Window } = {},
) {
  const target = options.target ?? window;
  const events = options.events ?? WARMUP_INTENT_EVENTS;
  let settled = false;
  let intent = false;
  let started = false;
  let cancelSettle: (() => void) | undefined;
  const cleanup = () => {
    for (const type of events) target.removeEventListener(type, onIntent, true);
    cancelSettle?.();
    cancelSettle = undefined;
  };
  const fire = () => {
    if (started) return;
    started = true;
    cleanup();
    start();
  };
  const onIntent = () => {
    intent = true;
    if (settled) fire();
  };
  for (const type of events) target.addEventListener(type, onIntent, { passive: true, capture: true });
  cancelSettle = whenPageSettles(queryClient, () => {
    settled = true;
    if (intent) fire();
  });
  return () => {
    if (!started) cleanup();
  };
}

