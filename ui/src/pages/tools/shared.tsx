import type { ReactNode } from "react";
import type {
  ToolRiskLevel,
  ToolPolicyDecision,
} from "@fructa/shared";
import { Badge } from "@/components/ui/badge";
import { QueryErrorState } from "@/components/QueryView";
import { StatusBadge } from "@/components/StatusBadge";

/** Risk classification badge for a catalog tool. */
export function RiskBadge({ risk }: { risk: ToolRiskLevel | null | undefined }) {
  if (!risk) return <Badge variant="outline">unknown</Badge>;
  const variant =
    risk === "high" || risk === "critical"
      ? "destructive"
      : risk === "medium"
        ? "secondary"
        : "outline";
  return <Badge variant={variant}>{risk}</Badge>;
}

/** Read/Write/Destructive capability chips. */
export function CapabilityBadges({
  isReadOnly,
  isWrite,
  isDestructive,
}: {
  isReadOnly?: boolean;
  isWrite?: boolean;
  isDestructive?: boolean;
}) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {isReadOnly ? <Badge variant="outline">read-only</Badge> : null}
      {isWrite ? <Badge variant="secondary">write</Badge> : null}
      {isDestructive ? <Badge variant="destructive">destructive</Badge> : null}
    </span>
  );
}

function decisionToStatusKey(decision: string): { key: string; label: string } {
  switch (decision) {
    case "allow":
    case "allowed":
      return { key: "allowed", label: "allowed" };
    case "deny":
    case "denied":
      return { key: "denied", label: "denied" };
    case "block":
      return { key: "block", label: "block" };
    case "require_approval":
    case "requires_approval":
      return { key: "require-approval", label: "require approval" };
    case "redact":
    case "redacted":
      return { key: "redacted", label: "redacted" };
    case "rate_limited":
      return { key: "rate-limit", label: "rate limited" };
    case "defer":
    case "deferred":
      return { key: "deferred", label: "deferred" };
    case "hidden":
      return { key: "hidden", label: "hidden" };
    default:
      return { key: decision, label: decision };
  }
}

/** Policy/gateway decision badge — canonical status colors. */
export function DecisionBadge({ decision }: { decision: ToolPolicyDecision | string | null | undefined }) {
  if (!decision) return <Badge variant="outline">—</Badge>;
  const { key, label } = decisionToStatusKey(decision.toString());
  return <StatusBadge status={key} label={label} />;
}

/** Compact relative time, falling back to absolute. */
export function RelativeTime({ value }: { value: Date | string | null | undefined }) {
  if (!value) return <span className="text-muted-foreground">never</span>;
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return <span className="text-muted-foreground">—</span>;
  const diffMs = Date.now() - date.getTime();
  const abs = Math.abs(diffMs);
  const mins = Math.round(abs / 60000);
  const isFuture = diffMs < 0;
  let text: string;
  if (mins < 1) text = "just now";
  else {
    const value =
      mins < 60 ? `${mins}m` : mins < 1440 ? `${Math.round(mins / 60)}h` : `${Math.round(mins / 1440)}d`;
    text = isFuture ? `in ${value}` : `${value} ago`;
  }
  return (
    <span title={date.toLocaleString()} className="text-muted-foreground">
      {text}
    </span>
  );
}

export function ToolsPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        {description ? <p className="max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </div>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" />
      {label}
    </div>
  );
}

/**
 * Compatibility wrapper over the shared `QueryErrorState`. Reads in this folder
 * gate on `useQueryView` and render `QueryErrorState` directly; this stays
 * exported only because `ui/src/pages/AgentToolsTab.tsx` (owned by another
 * task) still imports it. Remove after that migration lands.
 */
export function ErrorState({
  error,
  onRetry,
  action,
}: {
  error: unknown;
  onRetry?: () => void;
  action?: string;
}) {
  return <QueryErrorState error={error} action={action ?? "load Tools & Access"} onRetry={onRetry} size="panel" />;
}
