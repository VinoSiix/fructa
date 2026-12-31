import { uiStyle } from "@/lib/ui-refresh";
import { Link } from "@/lib/router";

export function LiveRunIndicator({
  agentRef,
  runId,
  liveCount,
  status = "running",
}: {
  agentRef: string;
  runId: string;
  liveCount: number;
  /** A queued turn is waiting to start, not working yet. */
  status?: string;
}) {
  const queued = status === "queued";
  return (
    <Link
      to={`/agents/${agentRef}/runs/${runId}`}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2 py-0.5 rounded-full ${queued ? uiStyle("bg-amber-500/10 hover:bg-amber-500/20", "bg-warning-surface hover:bg-selected") : uiStyle("bg-blue-500/10 hover:bg-blue-500/20", "bg-info-surface hover:bg-selected")} transition-colors no-underline`}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="relative flex h-2 w-2 shrink-0">
        {!queued && (
          <span className={`animate-pulse absolute inline-flex h-full w-full rounded-full ${uiStyle("bg-blue-400", "bg-interactive")} opacity-75`} />
        )}
        <span className={queued ? uiStyle("relative inline-flex rounded-full h-2 w-2 bg-amber-500", "relative inline-flex rounded-full h-2 w-2 bg-warning") : uiStyle("relative inline-flex rounded-full h-2 w-2 bg-blue-500", "relative inline-flex rounded-full h-2 w-2 bg-interactive")} />
      </span>
      <span className={`whitespace-nowrap text-(length:--text-micro) font-medium ${queued ? uiStyle("text-amber-600 dark:text-amber-400", "text-warning") : uiStyle("text-blue-600 dark:text-blue-400", "text-info")}`}>
        {queued ? "Queued" : "Live"}{liveCount > 1 ? ` (${liveCount})` : ""}
      </span>
    </Link>
  );
}
