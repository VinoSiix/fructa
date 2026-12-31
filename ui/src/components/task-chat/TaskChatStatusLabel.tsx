import { useEffect, useRef, useState, type ComponentProps } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { cn } from "@/lib/utils";
import { motionTokenMs } from "./motion-tokens";

/**
 * A status label that never swaps text abruptly: when the label changes, the
 * shown text fades out, then the new text fades in. The first label fades in
 * too. The old label lives only in the ::before overlay (from data), so the
 * element's textContent and screen-reader announcement always reflect the new
 * state immediately.
 */
export function TaskChatStatusLabel({
  label,
  className,
  textClassName,
  ...props
}: Omit<ComponentProps<"span">, "children"> & {
  label: string;
  /** Classes for the visible text (e.g. shimmer), never the transitioning shell. */
  textClassName?: string;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [swap, setSwap] = useState<{ previous: string | null; key: number }>({
    previous: null,
    key: 0,
  });
  const lastRef = useRef(label);
  if (lastRef.current !== label) {
    const previous = lastRef.current;
    lastRef.current = label;
    setSwap((current) => ({
      previous: reducedMotion ? null : previous,
      key: current.key + 1,
    }));
  }
  const previous = reducedMotion ? null : swap.previous;
  useEffect(() => {
    if (reducedMotion && swap.previous !== null) {
      setSwap((current) => ({ ...current, previous: null }));
    }
  }, [reducedMotion, swap.previous]);
  useEffect(() => {
    if (!previous) return;
    const timer = window.setTimeout(() => {
      setSwap((current) =>
        current.key === swap.key ? { ...current, previous: null } : current,
      );
    }, motionTokenMs("--motion-status-exit"));
    return () => window.clearTimeout(timer);
  }, [previous, swap.key]);
  return (
    <span
      {...props}
      className={cn("tc-status-swap", className)}
      data-status-previous={previous ?? undefined}
    >
      <span key={swap.key} className="tc-status-swap-text">
        <span className={textClassName}>{label}</span>
      </span>
    </span>
  );
}
