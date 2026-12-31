import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type MouseEvent as ReactMouseEvent } from "react";
import { cn } from "../lib/utils";

type MarqueeMeasure = () => void;
type PendingMarqueeMeasure = { readOverflow: () => number; setOverflow: (overflow: number) => void };

// React commits every CellMarquee layout effect in one pass. Measuring and
// applying state cell-by-cell let each cell's overflow update dirty
// style/layout again before the next cell read its rect, so a list with N
// overflowing cells forced N full style+layout recalcs. Read every pending
// cell against one clean layout, then apply the overflow updates together so
// React batches them into a single re-render.
const pendingMarqueeMeasures = new Map<object, PendingMarqueeMeasure>();
let marqueeMeasureFlushScheduled = false;

function flushMarqueeMeasures() {
  marqueeMeasureFlushScheduled = false;
  const pending = [...pendingMarqueeMeasures.values()];
  pendingMarqueeMeasures.clear();
  const measured = pending.map((entry) => [entry.setOverflow, entry.readOverflow()] as const);
  for (const [setOverflow, overflow] of measured) setOverflow(overflow);
}

function scheduleMarqueeMeasure(token: object, entry: PendingMarqueeMeasure) {
  pendingMarqueeMeasures.set(token, entry);
  if (marqueeMeasureFlushScheduled) return;
  marqueeMeasureFlushScheduled = true;
  queueMicrotask(flushMarqueeMeasures);
}

// Measure only cells near the viewport: rows inside `.task-row-deferred`
// (content-visibility: auto) would otherwise be laid out eagerly by the
// measurement even when they are off screen, defeating the deferred rendering,
// and visible rows would be laid out one by one instead of in the browser's
// normal paint pass.
const marqueeVisibilityCallbacks = new Map<Element, (visible: boolean) => void>();
let sharedMarqueeIntersectionObserver: IntersectionObserver | null = null;

function observeMarqueeVisibility(element: Element, onVisibilityChange: (visible: boolean) => void): () => void {
  if (typeof IntersectionObserver === "undefined") {
    onVisibilityChange(true);
    return () => {};
  }
  if (!sharedMarqueeIntersectionObserver) {
    sharedMarqueeIntersectionObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        marqueeVisibilityCallbacks.get(entry.target)?.(entry.isIntersecting);
      }
    }, { rootMargin: "200px 0px" });
  }
  marqueeVisibilityCallbacks.set(element, onVisibilityChange);
  sharedMarqueeIntersectionObserver.observe(element);
  return () => {
    marqueeVisibilityCallbacks.delete(element);
    sharedMarqueeIntersectionObserver?.unobserve(element);
  };
}

// One ResizeObserver and one fonts listener for every mounted cell instead of
// one per instance; callbacks still funnel through the shared measure queue so
// a resize/font-load wave reads layout once.
const marqueeResizeCallbacks = new Map<Element, Set<MarqueeMeasure>>();
let sharedMarqueeResizeObserver: ResizeObserver | null = null;

function observeMarqueeResize(element: Element, onResize: MarqueeMeasure): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  if (!sharedMarqueeResizeObserver) {
    sharedMarqueeResizeObserver = new ResizeObserver((entries) => {
      const callbacks = new Set<MarqueeMeasure>();
      for (const entry of entries) {
        const listeners = marqueeResizeCallbacks.get(entry.target);
        if (listeners) for (const listener of listeners) callbacks.add(listener);
      }
      for (const callback of callbacks) callback();
    });
  }
  let listeners = marqueeResizeCallbacks.get(element);
  if (!listeners) {
    listeners = new Set();
    marqueeResizeCallbacks.set(element, listeners);
    sharedMarqueeResizeObserver.observe(element);
  }
  listeners.add(onResize);
  return () => {
    const current = marqueeResizeCallbacks.get(element);
    if (!current) return;
    current.delete(onResize);
    if (current.size === 0) {
      marqueeResizeCallbacks.delete(element);
      sharedMarqueeResizeObserver?.unobserve(element);
    }
  };
}

const marqueeFontCallbacks = new Set<MarqueeMeasure>();
let marqueeFontListenerAttached = false;

function onMarqueeFontsLoaded(onFontsLoaded: MarqueeMeasure): () => void {
  const fonts = typeof document !== "undefined" ? document.fonts : undefined;
  if (!fonts || typeof fonts.addEventListener !== "function") return () => {};
  if (!marqueeFontListenerAttached) {
    marqueeFontListenerAttached = true;
    fonts.addEventListener("loadingdone", () => {
      for (const callback of marqueeFontCallbacks) callback();
    });
  }
  marqueeFontCallbacks.add(onFontsLoaded);
  return () => { marqueeFontCallbacks.delete(onFontsLoaded); };
}

/** Row overlays keep navigation intact; the row reports the cell under the pointer. */
export const HoveredCellContext = createContext<string | null>(null);

/** Shared hit testing for row overlays and ordinary links. Only the cell under
 * the pointer reveals, even when its navigation target covers the whole row. */
export function useCellMarqueeHover() {
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);
  const onMouseMove = (event: ReactMouseEvent<HTMLElement>) => {
    const cell = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-marquee-cell]")).find(element => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && event.clientX >= rect.left && event.clientX < rect.right;
    });
    setHoveredCell(cell?.dataset.marqueeCell ?? null);
  };
  return { hoveredCell, onMouseMove, clearHoveredCell: () => setHoveredCell(null) };
}

export function CellMarquee({ children, cell, active = false, className, slot = "cell-marquee", contentSlot = "cell-marquee-content", tabbable = true, interactWithParent = false, resetKey }: {
  children: ReactNode;
  cell: string;
  active?: boolean;
  className?: string;
  slot?: string;
  contentSlot?: string;
  tabbable?: boolean;
  /** Labels inside links/buttons reuse that control's pointer and keyboard target. */
  interactWithParent?: boolean;
  /** Reset when a parent menu changes state, without replaying on restored focus. */
  resetKey?: string | number | boolean;
}) {
  const hoveredCell = useContext(HoveredCellContext);
  const viewportRef = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLSpanElement>(null);
  const measureTokenRef = useRef<object | null>(null);
  if (measureTokenRef.current === null) measureTokenRef.current = {};
  const latestOverflowRef = useRef(0);
  const marqueeVisibleRef = useRef(false);
  const requestMeasureRef = useRef<(() => void) | null>(null);
  const previousResetKey = useRef(resetKey);
  const ignoreRestoredFocus = useRef(false);
  const [overflow, setOverflow] = useState(0);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [revealComplete, setRevealComplete] = useState(false);
  const [parentHovered, setParentHovered] = useState(false);
  const [parentFocused, setParentFocused] = useState(false);
  const hovered = hoveredCell === cell || parentHovered;
  const activated = hovered || ((active || focused || parentFocused) && (hoveredCell === null || hovered));
  const revealing = overflow > 0 && activated && !dismissed;

  useLayoutEffect(() => {
    if (previousResetKey.current === resetKey) return;
    previousResetKey.current = resetKey;
    const owner = viewportRef.current?.closest<HTMLElement>('a, button, [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]');
    // Menus restore focus to their trigger on dismissal. That is not a new
    // request to reveal its label; resume on pointer interaction or a new focus.
    ignoreRestoredFocus.current = true;
    setParentHovered(owner?.matches(":hover") ?? false);
    setFocused(false);
    setParentFocused(false);
  }, [resetKey]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    const token = measureTokenRef.current;
    if (!viewport || !content || !token) return;
    const readOverflow = () => {
      const width = viewport.getBoundingClientRect().width;
      // scrollWidth/clientWidth round to whole pixels even when text-overflow
      // has already clipped a fractional glyph. Measure the contents precisely.
      const range = content.ownerDocument.createRange();
      range.selectNodeContents(content);
      return width > 0 ? Math.max(0, range.getBoundingClientRect().width - width) : 0;
    };
    const measure = {
      readOverflow,
      setOverflow: (next: number) => {
        if (latestOverflowRef.current === next) return;
        latestOverflowRef.current = next;
        setOverflow(next);
      },
    };
    const requestMeasure = () => {
      if (marqueeVisibleRef.current) scheduleMarqueeMeasure(token, measure);
    };
    const requestMeasureNow = () => scheduleMarqueeMeasure(token, measure);
    requestMeasureRef.current = requestMeasureNow;
    if (marqueeVisibleRef.current) requestMeasureNow();
    const unobserveVisibility = observeMarqueeVisibility(viewport, (visible) => {
      marqueeVisibleRef.current = visible;
      if (visible) requestMeasureNow();
    });
    const unobserveViewport = observeMarqueeResize(viewport, requestMeasure);
    const unobserveContent = observeMarqueeResize(content, requestMeasure);
    const removeFontListener = onMarqueeFontsLoaded(requestMeasure);
    return () => {
      if (requestMeasureRef.current === requestMeasureNow) requestMeasureRef.current = null;
      pendingMarqueeMeasures.delete(token);
      unobserveVisibility();
      unobserveViewport();
      unobserveContent();
      removeFontListener();
    };
  }, [children, className]);

  useEffect(() => {
    if (activated) requestMeasureRef.current?.();
  }, [activated]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!interactWithParent || !viewport) return;
    const control = viewport.closest<HTMLElement>('a, button, [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]');
    const owner = control ?? viewport.closest<HTMLElement>("[data-marquee-surface]") ?? viewport;
    const move = (event: MouseEvent) => {
      ignoreRestoredFocus.current = false;
      if (control) { setParentHovered(true); return; }
      const rect = viewport.getBoundingClientRect();
      setParentHovered(event.clientX >= rect.left && event.clientX < rect.right && event.clientY >= rect.top && event.clientY < rect.bottom);
    };
    const leave = () => setParentHovered(false);
    const focus = () => { if (!ignoreRestoredFocus.current) setParentFocused(true); };
    const blur = (event: FocusEvent) => {
      if (!(event.relatedTarget instanceof Node && owner.contains(event.relatedTarget))) {
        ignoreRestoredFocus.current = false;
        setParentFocused(false);
      }
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setDismissed(true); };
    owner.addEventListener("mouseenter", move);
    owner.addEventListener("mousemove", move);
    owner.addEventListener("mouseleave", leave);
    owner.addEventListener("focus", focus, true);
    owner.addEventListener("blur", blur, true);
    owner.addEventListener("keydown", key);
    return () => {
      owner.removeEventListener("mouseenter", move);
      owner.removeEventListener("mousemove", move);
      owner.removeEventListener("mouseleave", leave);
      owner.removeEventListener("focus", focus, true);
      owner.removeEventListener("blur", blur, true);
      owner.removeEventListener("keydown", key);
    };
  }, [interactWithParent]);
  useEffect(() => setDismissed(false), [hovered, active, focused, parentFocused]);
  useEffect(() => setRevealComplete(false), [revealing, overflow]);

  return (
    <span
      ref={viewportRef}
      data-slot={slot}
      data-cell-marquee
      data-truncated={overflow > 0 ? "true" : undefined}
      data-revealing={revealing ? "true" : undefined}
      data-reveal-complete={revealing && revealComplete ? "true" : undefined}
      className={cn("cell-marquee", className)}
      style={{ "--cell-marquee-overflow": overflow } as CSSProperties}
      tabIndex={tabbable && overflow > 0 ? 0 : undefined}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onKeyDown={event => { if (event.key === "Escape") setDismissed(true); }}
    >
      <span className="cell-marquee-viewport">
        <span
          ref={contentRef}
          data-slot={contentSlot}
          className="cell-marquee-content"
          onTransitionRun={() => setRevealComplete(false)}
          onTransitionEnd={event => { if (event.propertyName === "transform") setRevealComplete(true); }}
          onTransitionCancel={() => setRevealComplete(false)}
        >{children}</span>
      </span>
    </span>
  );
}
