import { uiStyle } from "@/lib/ui-refresh";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "@/lib/router";
import CountUp from "@/components/reactbits/count-up";
import SpotlightCard from "@/components/reactbits/spotlight-card";

export interface MetricNumber {
  to: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  separator?: string;
  duration?: number;
}

interface MetricCardProps {
  icon: LucideIcon;
  value: string | number;
  /** When set, the number animates from zero the first time it scrolls into view. */
  numeric?: MetricNumber;
  label: string;
  description?: ReactNode;
  to?: string;
  onClick?: () => void;
  /** Use the shared bordered Card surface instead of an unframed metric. */
  appearance?: "plain" | "card";
}

export function MetricCard({ icon: Icon, value, numeric, label, description, to, onClick, appearance = "plain" }: MetricCardProps) {
  const isClickable = !!(to || onClick);
  // CountUp observes the viewport; environments without IntersectionObserver
  // (jsdom) get the plain value immediately.
  const canAnimate = typeof IntersectionObserver !== "undefined";

  const content = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[1.6rem] font-semibold leading-none tracking-[-0.02em] tabular-nums sm:text-[1.85rem]">
          {numeric && canAnimate ? (
            <CountUp
              to={numeric.to}
              prefix={numeric.prefix}
              suffix={numeric.suffix}
              decimals={numeric.decimals}
              separator={numeric.separator ?? (Math.abs(numeric.to) >= 1000 ? "," : "")}
              duration={numeric.duration ?? 1.1}
              easing="easeOut"
              trigger="view"
            />
          ) : (
            value
          )}
        </p>
        <p className="mt-2 text-[13px] font-medium text-muted-foreground">{label}</p>
        {description && (
          <div className={uiStyle("text-xs text-muted-foreground/70 mt-1.5 hidden sm:block", "text-xs text-muted-foreground mt-1.5 hidden sm:block")}>{description}</div>
        )}
      </div>
      {appearance === "card" ? (
        <span className="grid size-7 shrink-0 place-items-center rounded-md border border-border bg-muted/40 text-muted-foreground">
          <Icon className="h-3.5 w-3.5" />
        </span>
      ) : (
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/60" />
      )}
    </div>
  );
  const surfaceClassName = `h-full px-4 py-4 sm:px-5 sm:py-[1.15rem] rounded-lg transition-[background-color,border-color,box-shadow,transform] duration-200${isClickable ? " hover:bg-accent/40 cursor-pointer" : ""}`;
  const inner = appearance === "card" ? (
    <SpotlightCard
      data-slot="card"
      intensity={0.16}
      borderGlow={0.55}
      spotlightSize={280}
      softness={0.85}
      proximity={70}
      smoothing={0.35}
      className={`${surfaceClassName} border border-border bg-card text-card-foreground`}
    >
      {content}
    </SpotlightCard>
  ) : (
    <div className={surfaceClassName}>{content}</div>
  );

  if (to) {
    return (
      <Link to={to} className="no-underline text-inherit h-full" onClick={onClick}>
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <div className="h-full" onClick={onClick}>
        {inner}
      </div>
    );
  }

  return inner;
}
