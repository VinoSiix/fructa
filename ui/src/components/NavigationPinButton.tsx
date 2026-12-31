import { Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import type { usePinnedNavigation } from "@/hooks/usePinnedNavigation";

export type PinControls = Pick<ReturnType<typeof usePinnedNavigation>, "keys" | "canPin" | "toggle">;

/** Pin glyph whose slash draws from top-left to bottom-right when pinned. */
export function AnimatedPinIcon({ pinned, className }: { pinned: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-flex shrink-0", className ?? "size-3.5")} aria-hidden="true">
      <Pin className="size-full" aria-hidden="true" />
      <svg
        viewBox="0 0 24 24"
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line
          x1="3"
          y1="3"
          x2="21"
          y2="21"
          pathLength={1}
          strokeDasharray="1"
          className={cn(
            "transition-[stroke-dashoffset] duration-200 ease-out motion-reduce:transition-none",
            pinned ? "[stroke-dashoffset:0]" : "[stroke-dashoffset:1]",
          )}
        />
      </svg>
    </span>
  );
}

interface NavigationPinButtonProps {
  pinKey: string;
  label: string;
  pins: PinControls;
  className: string;
}

export function NavigationPinButton({ pinKey, label, pins, className }: NavigationPinButtonProps) {
  const pinned = pins.keys.has(pinKey);
  const action = `${pinned ? "Unpin" : "Pin"} ${label}`;

  return (
    <button
      type="button"
      aria-label={action}
      title={`${action} ${pinned ? "from" : "to"} sidebar`}
      aria-pressed={pinned}
      disabled={!pins.canPin}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        pins.toggle(pinKey);
      }}
      className={cn(
        "flex items-center justify-center rounded-md outline-none hover:text-foreground",
        pinned ? "text-foreground" : "text-muted-foreground",
        className,
      )}
    >
      <AnimatedPinIcon pinned={pinned} className="size-3.5" />
    </button>
  );
}
