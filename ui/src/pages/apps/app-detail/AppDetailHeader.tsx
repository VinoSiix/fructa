import { ArrowLeft, Check, Loader2, Pencil } from "lucide-react";
import { connectionDisplaySecondaryHint, type ToolConnection } from "@fructa/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/lib/router";
import { cn } from "@/lib/utils";
import { ANALYTICS_MASK_CLASS } from "@/lib/analytics/privacy";
import { AppLogo } from "../AppLogo";
import { UnverifiedServerBadge } from "../UnverifiedServerBadge";
import { ConnectionProvenanceChip } from "../ConnectionProvenanceChip";
import {
  appDefinitionDarkLogoUrl,
  appDefinitionLogoUrl,
  type AppGalleryDisplayEntry,
} from "../app-definition-display";

export type StatusInfo = { label: string; tone: "connected" | "attention" | "paused" };

function unverifiedRemoteHost(connection: ToolConnection): string | null {
  const sourceTemplateKey = connection.config?.sourceTemplateKey ?? connection.transportConfig.sourceTemplateKey;
  if (
    connection.transport !== "mcp_remote"
    || (typeof sourceTemplateKey === "string" && sourceTemplateKey.trim())
  ) return null;

  const value = connection.config?.url
    ?? connection.config?.endpoint
    ?? connection.config?.remoteUrl
    ?? connection.transportConfig.url
    ?? connection.transportConfig.endpoint
    ?? connection.transportConfig.remoteUrl;
  if (typeof value !== "string") return null;

  try {
    return new URL(value).host || null;
  } catch {
    return null;
  }
}

function StatusBadge({ status }: { status: StatusInfo }) {
  const klass: Record<StatusInfo["tone"], string> = {
    connected: "bg-(--status-task-done)/15 text-(--status-task-icon-done)",
    attention: "bg-(--status-task-todo)/15 text-(--status-task-icon-todo)",
    paused: "bg-muted text-muted-foreground",
  };
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs", klass[status.tone])}>
      {status.tone === "connected" && <Check className="size-3" aria-hidden />}
      {status.label}
    </span>
  );
}

export function AppDetailHeader({
  appName,
  connection,
  logoEntry,
  brandKey,
  allowRemoteLogo,
  status,
  actionCount,
  canRename = true,
  renaming,
  nameDraft,
  renamePending,
  onNameDraftChange,
  onRenameStart,
  onRenameCancel,
  onRenameSubmit,
}: {
  appName: string;
  connection: ToolConnection;
  logoEntry: AppGalleryDisplayEntry | null;
  brandKey: string | null;
  allowRemoteLogo: boolean;
  status: StatusInfo;
  actionCount: number | null;
  canRename?: boolean;
  renaming: boolean;
  nameDraft: string;
  renamePending: boolean;
  onNameDraftChange: (value: string) => void;
  onRenameStart: () => void;
  onRenameCancel: () => void;
  onRenameSubmit: (value: string) => void;
}) {
  const unverifiedHost = unverifiedRemoteHost(connection);
  const hint = connectionDisplaySecondaryHint(connection);
  return (
    <header className="flex flex-wrap items-center gap-4">
      <AppLogo
        name={appName}
        brandKey={brandKey}
        logoUrl={appDefinitionLogoUrl(logoEntry)}
        darkLogoUrl={appDefinitionDarkLogoUrl(logoEntry)}
        allowRemoteFallback={allowRemoteLogo}
        size={64}
        className="rounded-2xl"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {renaming ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              onRenameSubmit(nameDraft.trim());
            }}
          >
            <Input
              aria-label="App name"
              value={nameDraft}
              onChange={(event) => onNameDraftChange(event.target.value)}
              className="h-9 w-64 text-lg font-semibold"
              autoFocus
            />
            <Button type="submit" size="sm" disabled={renamePending || !nameDraft.trim()}>
              {renamePending ? <Loader2 className="size-3.5 animate-spin" /> : "Save"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onRenameCancel} disabled={renamePending}>
              Cancel
            </Button>
          </form>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5">
            <h1 className={cn("truncate text-2xl leading-8 font-semibold tracking-tight text-foreground", ANALYTICS_MASK_CLASS)}>{appName}</h1>
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0 text-muted-foreground"
              aria-label="Rename app"
              disabled={!canRename}
              onClick={onRenameStart}
            >
              <Pencil aria-hidden />
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <StatusBadge status={status} />
          {connection.config?.provider !== "agentmail" && actionCount !== null && (
            <span className="tabular-nums">
              {actionCount} {actionCount === 1 ? "action" : "actions"} available
            </span>
          )}
          {hint ? <span>{hint}</span> : null}
          {unverifiedHost ? <UnverifiedServerBadge host={unverifiedHost} /> : null}
          <ConnectionProvenanceChip connection={connection} />
        </div>
      </div>
    </header>
  );
}

/** Returns from a connection to the plugin it belongs to, or to the marketplace when it has none. */
export function ConnectionBackLink({ label, href }: { label: string; href: string }) {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-3 h-8 self-start text-muted-foreground">
      <Link to={href} aria-label={`Back to ${label}`}>
        <ArrowLeft aria-hidden />
        {label}
      </Link>
    </Button>
  );
}