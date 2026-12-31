import { uiStyle } from "@/lib/ui-refresh";
import { useState } from "react";
import type { ToolCatalogEntry } from "@fructa/shared";
import { Button } from "@/components/ui/button";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { ACTION_PAGE_SIZE } from "./constants";
import { actionLabel } from "./action-permissions";

export function QuarantinedActionsReview({
  entries,
  disabled,
  onSubmit,
}: {
  entries: ToolCatalogEntry[];
  disabled: boolean;
  onSubmit: (enabledIds: string[]) => void;
}) {
  const [enabledIds, setEnabledIds] = useState<Set<string>>(new Set());
  const [visibleLimit, setVisibleLimit] = useState(ACTION_PAGE_SIZE);
  const count = entries.length;
  const selectedIds = entries.filter((entry) => enabledIds.has(entry.id)).map((entry) => entry.id);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className={uiStyle("text-sm font-semibold text-amber-800 dark:text-amber-200", "text-sm font-semibold text-warning")}>
            Review {count} new {count === 1 ? "action" : "actions"}
          </div>
          <p className={uiStyle("mt-1 text-xs text-amber-700 dark:text-amber-300", "mt-1 text-xs text-warning")}>
            Turn on the actions agents may use. Anything left off stays blocked when you save.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={`text-xs font-medium ${uiStyle("text-amber-800 hover:text-amber-950 dark:text-amber-200 dark:hover:text-amber-50", "text-warning hover:text-foreground")}`}
            disabled={disabled}
            onClick={() => setEnabledIds(new Set(entries.map((entry) => entry.id)))}
          >
            Turn all on
          </button>
          <button
            type="button"
            className={`text-xs font-medium ${uiStyle("text-amber-800 hover:text-amber-950 dark:text-amber-200 dark:hover:text-amber-50", "text-warning hover:text-foreground")}`}
            disabled={disabled}
            onClick={() => setEnabledIds(new Set())}
          >
            Turn all off
          </button>
        </div>
      </div>
      <div className="divide-y divide-border">
        {entries.slice(0, visibleLimit).map((entry) => {
          const enabled = enabledIds.has(entry.id);
          const label = actionLabel(entry);
          return (
            <div key={entry.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-foreground">{label}</div>
                {entry.description && (
                  <div className="truncate text-xs text-muted-foreground">{entry.description}</div>
                )}
              </div>
              <ToggleSwitch
                aria-label={`${label} allowed`}
                checked={enabled}
                disabled={disabled}
                onCheckedChange={(next) => {
                  setEnabledIds((current) => {
                    const updated = new Set(current);
                    if (next) updated.add(entry.id);
                    else updated.delete(entry.id);
                    return updated;
                  });
                }}
              />
            </div>
          );
        })}
      </div>
      {visibleLimit < count ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setVisibleLimit(limit => limit + ACTION_PAGE_SIZE)}>
          Show more new actions
        </Button>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <span className={uiStyle("text-xs text-amber-700 dark:text-amber-300", "text-xs text-warning")}>
          {selectedIds.length} of {count} will be on
        </span>
        <Button size="sm" disabled={disabled} onClick={() => onSubmit(selectedIds)}>
          {disabled ? "Saving…" : "Save choices"}
        </Button>
      </div>
    </section>
  );
}
