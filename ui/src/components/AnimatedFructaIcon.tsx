import { cn } from "../lib/utils";
import { useBlockingPageGate } from "../hooks/usePageContentReady";

/** Screen-reader-only loading state; no visible loading chrome or motion. */
export function FructaLoading({ className }: { className?: string }) {
  useBlockingPageGate();
  return (
    <span role="status" className={cn("sr-only", className)}>
      Loading…
    </span>
  );
}
