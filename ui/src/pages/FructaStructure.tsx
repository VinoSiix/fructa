import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/lib/router";
import {
  ISSUE_SUMMARIES_MAX_IDS,
  type Agent,
  type IssueSummary,
} from "@fructa/shared";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Crown,
  DollarSign,
  GitBranch,
  MessagesSquare,
  Moon,
  Pencil,
  SearchX,
  Users,
} from "lucide-react"
import { evaluateBoardAccessPermission } from "../api/access";
import { useBoardAccessQuery } from "../api/board-access-query";
import { agentsApi } from "../api/agents";
import { issuesApi } from "../api/issues";
import { costsApi } from "../api/costs";
import type { LiveRunForIssue } from "../api/heartbeats";
import { getAdapterLabel, agentDisplayAdapterType } from "../adapters/adapter-display-registry";
import { AgentAvatar } from "../components/AgentAvatar";
import { AgentCharacter } from "../components/AgentCharacter";
import { AgentStatusBadge } from "../components/StatusBadge";
import { usePrimaryAgentPresentation } from "@/components/primary-agent/PrimaryAgentPresentation";
import CountUp from "../components/reactbits/count-up";
import { EmptyState } from "../components/EmptyState";
import { LiveRunIndicator } from "../components/LiveRunIndicator";
import { PageSkeleton } from "../components/PageSkeleton";
import { QueryErrorState, isQueryViewSettled, useQueryView } from "../components/QueryView";
import { ToolbarSearch } from "../components/ToolbarSearch";
import { Button } from "../components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "../components/ui/sheet";
import { useBreadcrumbs } from "../context/BreadcrumbContext";
import { useCompany } from "../context/CompanyContext";
import { useDialogActions } from "../context/DialogContext";
import { useSidebar } from "../context/SidebarContext";
import { formatCents } from "../lib/utils";
import { useAgentChatEnabled } from "../hooks/useAgentChatEnabled";
import { useCompanyLiveRunsQuery } from "../hooks/useCompanyLiveRunsQuery";
import { usePageContentReady } from "../hooks/usePageContentReady";
import { companyAgentsQuery } from "../lib/company-agents-query";
import { queryKeys } from "../lib/queryKeys";
import { agentRouteRef, agentUrl, cn, issueUrl, relativeTime } from "../lib/utils";
import {
  buildStructureTree,
  collectStructureNodeIds,
  collectStructureStats,
  currentWorkLabel,
  filterStructureTree,
  firstMatchedStructureNodeId,
  indexLiveRunsByAgent,
  indexStructureNodes,
  indexStructureParents,
  structureCharacterState,
  structureManagerCandidates,
  structureRoleLabel,
  structureRunCounts,
  structureRunSummaryLabel,
  structureStatusLabel,
  visibleStructureNodeIds,
  type StructureNode,
} from "./fructa-structure/model";
import { ReportingLineDialog } from "./fructa-structure/ReportingLineDialog";

function liveStateFor(node: StructureNode, liveRunsByAgent: ReadonlyMap<string, LiveRunForIssue[]>) {
  const status = node.agent?.status ?? node.status;
  const runs = liveRunsByAgent.get(node.id) ?? [];
  const { running, queued } = structureRunCounts(runs);
  return {
    status,
    runs,
    runningCount: running,
    queuedCount: queued,
    runningRun: runs.find((run) => run.status === "running") ?? null,
    queuedRun: runs.find((run) => run.status === "queued") ?? null,
    characterState: structureCharacterState(status, running, queued),
  };
}

function StatTile({
  label,
  value,
  detail,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number | string;
  detail: string;
  icon: typeof Users;
  tone?: "live" | "paused";
}) {
  const canAnimate = typeof IntersectionObserver !== "undefined";
  const live = tone === "live";
  const paused = tone === "paused";
  return (
    <div className="h-full rounded-lg border border-border bg-card px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[1.6rem] font-semibold leading-none tracking-[-0.02em] tabular-nums text-foreground">
            {canAnimate && typeof value === "number" ? (
              <CountUp
                to={value}
                duration={1.1}
                easing="easeOut"
                trigger="view"
              />
            ) : (
              value
            )}
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
            {live ? (
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-pulse absolute inline-flex h-full w-full rounded-full bg-muted-foreground opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-muted-foreground" />
              </span>
            ) : paused ? (
              <span className="size-2 shrink-0 rounded-full bg-muted-foreground" aria-hidden="true" />
            ) : null}
            {label}
          </p>
          <div className="mt-1.5 text-xs text-muted-foreground">{detail}</div>
        </div>
        <span className="grid size-7 shrink-0 place-items-center rounded-md border border-border bg-muted/40 text-muted-foreground">
          <Icon className="h-3.5 w-3.5" aria-hidden />
        </span>
      </div>
    </div>
  );
}

function isPrimaryStructureNode(node: StructureNode, primaryAgentId: string | null): boolean {
  if (primaryAgentId) return node.id === primaryAgentId;
  return node.role === "ceo" || (node.depth === 0 && node.name.trim().toLowerCase() === "chief of staff");
}

interface StructureBranchProps {
  nodes: StructureNode[];
  depth?: number;
  primaryAgentId: string | null;
  selectedId: string | null;
  activeId: string | null;
  collapsedIds: ReadonlySet<string>;
  liveRunsByAgent: ReadonlyMap<string, LiveRunForIssue[]>;
  issuesById: ReadonlyMap<string, IssueSummary>;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  registerRow: (id: string, element: HTMLButtonElement | null) => void;
  onRowKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>, node: StructureNode) => void;
}

function StructureNode({
  node,
  depth,
  primaryAgentId,
  selectedId,
  activeId,
  collapsedIds,
  liveRunsByAgent,
  issuesById,
  onSelect,
  onToggle,
  registerRow,
  onRowKeyDown,
}: StructureBranchProps & { node: StructureNode; depth: number }) {
  const agent = node.agent;
  const {
    status,
    runs,
    runningCount,
    queuedCount,
  } = liveStateFor(node, liveRunsByAgent);
  const expanded = !collapsedIds.has(node.id);
  const selected = selectedId === node.id;
  const hasChildren = node.children.length > 0;
  const work = currentWorkLabel(runs, issuesById);
  const runStateLabel =
    runningCount > 0 ? ", working" : queuedCount > 0 ? ", queued" : "";
  const isMainAgent = isPrimaryStructureNode(node, primaryAgentId);
  const roleLabelText = structureRoleLabel(node.role);

  return (
    <li
      role="treeitem"
      aria-level={node.depth + 1}
      aria-expanded={hasChildren ? expanded : undefined}
      aria-selected={selected}
    >
      <div
        className={cn(
          "relative flex shrink-0 items-start gap-1.5 rounded-lg border px-2 py-2 transition-colors",
          isMainAgent ? "min-w-[230px] max-w-[280px]" : "min-w-[210px] max-w-[260px]",
          selected
            ? "border-primary/50 bg-primary/5"
            : node.matched
              ? "border-primary/30 bg-card"
              : "border-border bg-card/50 hover:bg-accent/40",
        )}
        title={`${node.name} — ${structureRoleLabel(node.role)}${agent?.title ? ` · ${agent.title}` : ""} · ${structureStatusLabel(status)}${work ? ` · ${work}` : ""}`}
      >
        <button
          type="button"
          ref={(element) => registerRow(node.id, element)}
          tabIndex={activeId === node.id ? 0 : -1}
          onClick={() => onSelect(node.id)}
          onKeyDown={(event) => onRowKeyDown(event, node)}
          aria-pressed={selected}
          aria-label={`Inspect ${node.name}, ${structureRoleLabel(node.role)}, ${structureStatusLabel(status)}${runStateLabel}`}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <AgentAvatar
            agent={agent ?? { id: node.id, name: node.name }}
            size={40}
            className="shrink-0"
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1">
              <span className="truncate text-sm font-semibold text-foreground">{node.name}</span>
              {isMainAgent ? (
                <span
                  role="img"
                  aria-label="Main agent"
                  title="Main agent"
                  className="inline-flex shrink-0 text-foreground"
                >
                  <Crown aria-hidden="true" className="size-5 fill-current" />
                </span>
              ) : null}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {roleLabelText}
            </span>
          </span>
        </button>
      </div>

      {hasChildren && expanded && depth > 0 && (
        <StructureBranch
          nodes={node.children}
          depth={depth + 1}
          primaryAgentId={primaryAgentId}
          selectedId={selectedId}
          activeId={activeId}
          collapsedIds={collapsedIds}
          liveRunsByAgent={liveRunsByAgent}
          issuesById={issuesById}
          onSelect={onSelect}
          onToggle={onToggle}
          registerRow={registerRow}
          onRowKeyDown={onRowKeyDown}
        />
      )}
    </li>
  );
}

function StructureBranch({
  nodes,
  depth = 0,
  primaryAgentId,
  selectedId,
  activeId,
  collapsedIds,
  liveRunsByAgent,
  issuesById,
  onSelect,
  onToggle,
  registerRow,
  onRowKeyDown,
}: StructureBranchProps) {
  if (depth === 0) {
    return (
      <div
        role="tree"
        aria-label="Crew reporting lines"
        aria-describedby="fructa-structure-tree-help"
        className="crew-ladder"
      >
        {nodes.map((node) => {
          const expanded = !collapsedIds.has(node.id);
          return (
            <div key={node.id} className="crew-ladder-tree">
              <ul role="presentation" className="flex justify-center">
                <StructureNode
                  node={node}
                  depth={0}
                  primaryAgentId={primaryAgentId}
                  nodes={nodes}
                  selectedId={selectedId}
                  activeId={activeId}
                  collapsedIds={collapsedIds}
                  liveRunsByAgent={liveRunsByAgent}
                  issuesById={issuesById}
                  onSelect={onSelect}
                  onToggle={onToggle}
                  registerRow={registerRow}
                  onRowKeyDown={onRowKeyDown}
                />
              </ul>
              {node.children.length > 0 && expanded && (
                <div className="crew-ladder-branches">
                  {node.children.map((child) => (
                    <ul role="group" key={child.id} className="crew-ladder-branch">
                      <StructureNode
                        node={child}
                        depth={1}
                        primaryAgentId={primaryAgentId}
                        nodes={nodes}
                        selectedId={selectedId}
                        activeId={activeId}
                        collapsedIds={collapsedIds}
                        liveRunsByAgent={liveRunsByAgent}
                        issuesById={issuesById}
                        onSelect={onSelect}
                        onToggle={onToggle}
                        registerRow={registerRow}
                        onRowKeyDown={onRowKeyDown}
                      />
                    </ul>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <ul role="group" className="mt-2 ml-1.5 space-y-2 pl-1">
      {nodes.map((node) => (
        <StructureNode
          key={node.id}
          node={node}
          depth={depth}
          primaryAgentId={primaryAgentId}
          nodes={nodes}
          selectedId={selectedId}
          activeId={activeId}
          collapsedIds={collapsedIds}
          liveRunsByAgent={liveRunsByAgent}
          issuesById={issuesById}
          onSelect={onSelect}
          onToggle={onToggle}
          registerRow={registerRow}
          onRowKeyDown={onRowKeyDown}
        />
      ))}
    </ul>
  );
}

interface StructureDetailProps {
  node: StructureNode;
  primaryAgentId: string | null;
  agentsById: ReadonlyMap<string, Agent>;
  nodesById: ReadonlyMap<string, StructureNode>;
  liveRunsByAgent: ReadonlyMap<string, LiveRunForIssue[]>;
  issuesById: ReadonlyMap<string, IssueSummary>;
  chatEnabled: boolean;
  canEditReportingLine?: boolean;
  onEditReportingLine?: (agentId: string) => void;
  onSelect: (id: string) => void;
  className?: string;
}

function StructureDetail({
  node,
  primaryAgentId,
  agentsById,
  nodesById,
  liveRunsByAgent,
  issuesById,
  chatEnabled,
  canEditReportingLine = false,
  onEditReportingLine,
  onSelect,
  className,
}: StructureDetailProps) {
  const agent = node.agent;
  const {
    status,
    runs,
    runningCount,
    queuedCount,
    queuedRun,
  } = liveStateFor(node, liveRunsByAgent);
  const canChangeManager = Boolean(
    canEditReportingLine &&
    agent &&
    onEditReportingLine &&
    (agent.reportsTo != null ||
      structureManagerCandidates([...agentsById.values()], agent.id, node).length > 0),
  );
  const agentRef = agent ? agentRouteRef(agent) : node.id;
  const profileHref = agent ? agentUrl(agent) : `/agents/${node.id}`;
  const parentAgentId = agent?.reportsTo ?? null;
  const parentNode = parentAgentId ? nodesById.get(parentAgentId) ?? null : null;
  const parentAgent = parentAgentId
    ? agentsById.get(parentAgentId) ?? parentNode?.agent ?? null
    : null;
  const runSummary = structureRunSummaryLabel(runningCount, queuedCount);
  const adapterLabel = agent ? getAdapterLabel(agentDisplayAdapterType(agent)) : null;

  return (
    <div
      id={`fructa-structure-detail-${node.id}`}
      className={cn("fructa-structure-panel rounded-lg border border-border bg-card/60 p-4", className)}
    >
      <div className="flex items-start gap-4">
        <AgentCharacter
          agent={agent ?? { id: node.id, name: node.name }}
          size={64}
          state="idle"
          className="shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <div className="min-w-0 truncate text-base font-semibold text-foreground">{node.name}</div>
              {isPrimaryStructureNode(node, primaryAgentId) ? (
                <span
                  role="img"
                  aria-label="Main agent"
                  title="Main agent"
                  className="inline-flex shrink-0 text-foreground"
                >
                  <Crown aria-hidden="true" className="size-5 fill-current" />
                </span>
              ) : null}
            </div>
            <AgentStatusBadge status={status} />
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {structureRoleLabel(node.role)}
            {agent?.title && agent.title !== structureRoleLabel(node.role) ? ` · ${agent.title}` : ""}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to={profileHref}>
                Open profile
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            </Button>
            {chatEnabled && (
              <Button asChild size="sm" variant="ghost">
                <Link to={`/chats/${encodeURIComponent(agentRef)}`}>
                  <MessagesSquare className="size-3.5" aria-hidden />
                  Chat
                </Link>
              </Button>
            )}
          </div>
          {queuedRun ? (
            <div className="mt-2">
              <LiveRunIndicator
                agentRef={agentRef}
                runId={queuedRun.id}
                liveCount={queuedCount}
                status="queued"
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4 space-y-4 border-t border-border pt-4">
        <section aria-labelledby={`fructa-structure-work-${node.id}`} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 id={`fructa-structure-work-${node.id}`} className="text-xs font-semibold text-muted-foreground">
              Current work
            </h2>
            {runSummary && (
              <span className="text-(length:--text-micro) text-muted-foreground tabular-nums">
                {runSummary}
              </span>
            )}
          </div>
          {runs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No live work right now.</p>
          ) : (
            <ul className="space-y-2">
              {runs.map((run) => {
                const issue = run.issueId ? issuesById.get(run.issueId) : undefined;
                const message = run.currentStatusMessage?.trim();
                const runQueued = run.status === "queued";
                return (
                  <li key={run.id} className="rounded-md border border-border bg-background/40 px-2.5 py-2">
                    {issue ? (
                      <Link
                        to={issueUrl(issue)}
                        className="flex items-start gap-1.5 rounded-sm text-sm font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {runQueued ? (
                          <Clock className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
                        ) : (
                          <Activity className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                        )}
                        <span className="min-w-0">
                          {issue.identifier && (
                            <span className="mr-1 font-mono text-xs text-muted-foreground">
                              {issue.identifier}
                            </span>
                          )}
                          <span>{issue.title}</span>
                        </span>
                      </Link>
                    ) : (
                      <div className="flex items-start gap-1.5 text-sm font-medium text-foreground">
                        {runQueued ? (
                          <Clock className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
                        ) : (
                          <Activity className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                        )}
                        <span>
                          {message ||
                            (runQueued
                              ? "Waiting to start"
                              : run.issueId
                                ? "Working on a task"
                                : "Working")}
                        </span>
                      </div>
                    )}
                    {issue && message && (
                      <p className="mt-1 text-xs text-muted-foreground">{message}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className={runQueued ? "text-warning" : undefined}>
                        {runQueued ? "Waiting to start" : "Working now"}
                      </span>
                      {run.startedAt && <span>started {relativeTime(run.startedAt)}</span>}
                      <Link
                        to={`/agents/${encodeURIComponent(agentRef)}/runs/${run.id}`}
                        className="ml-auto inline-flex items-center gap-1 rounded-sm text-info hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        View run
                        <ArrowUpRight className="size-3" aria-hidden />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby={`fructa-structure-line-${node.id}`} className="space-y-2">
          <h2 id={`fructa-structure-line-${node.id}`} className="text-xs font-semibold text-muted-foreground">
            Reporting line
          </h2>
          <dl className="space-y-2 text-sm">
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted-foreground">Reports to</dt>
              <dd className="flex min-w-0 flex-col items-end gap-1 text-right">
                {parentNode ? (
                  <button
                    type="button"
                    onClick={() => onSelect(parentNode.id)}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <AgentAvatar
                      agent={parentAgent ?? { id: parentNode.id, name: parentNode.name }}
                      size={20}
                    />
                    <span className="truncate">{parentNode.name}</span>
                  </button>
                ) : parentAgent ? (
                  <Link
                    to={agentUrl(parentAgent)}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <AgentAvatar agent={parentAgent} size={20} />
                    <span className="truncate">{parentAgent.name}</span>
                  </Link>
                ) : (
                  <span className="text-muted-foreground">Top-level</span>
                )}
                {canChangeManager && agent ? (
                  <button
                    type="button"
                    onClick={() => onEditReportingLine?.(agent.id)}
                    aria-label={`Change who ${node.name} reports to`}
                    className="inline-flex min-h-5 items-center gap-1 rounded-sm px-1 text-xs font-medium text-info hover:bg-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-9"
                  >
                    <Pencil className="size-3" aria-hidden />
                    Change manager
                  </button>
                ) : null}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted-foreground">Direct reports</dt>
              <dd className="text-right tabular-nums text-foreground">{node.children.length}</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted-foreground">Team below</dt>
              <dd className="text-right tabular-nums text-foreground">{node.descendants}</dd>
            </div>
            {adapterLabel && (
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">Harness</dt>
                <dd className="min-w-0 truncate text-right text-foreground">{adapterLabel}</dd>
              </div>
            )}
            {agent?.lastHeartbeatAt && (
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">Last heartbeat</dt>
                <dd className="text-right text-foreground">{relativeTime(agent.lastHeartbeatAt)}</dd>
              </div>
            )}
            {agent?.pauseReason && (
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">Pause reason</dt>
                <dd className="min-w-0 truncate text-right text-foreground">
                  {agent.pauseReason.replace(/_/g, " ")}
                </dd>
              </div>
            )}
          </dl>

          {node.children.length > 0 && (
            <div className="space-y-1 pt-1">
              {node.children.map((child) => {
                const childAgent = child.agent;
                return (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => onSelect(child.id)}
                    className="flex w-full min-w-0 items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <AgentAvatar
                      agent={childAgent ?? { id: child.id, name: child.name }}
                      size={24}
                    />
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">{child.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {structureRoleLabel(child.role)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {agent?.orgChainHealth?.status === "invalid_org_chain" && (
            <p className="flex items-start gap-1.5 rounded-md border border-warning/30 bg-warning-surface px-2.5 py-2 text-xs text-warning">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{agent.orgChainHealth.repairGuidance ?? "This reporting chain needs repair."}</span>
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

export function FructaStructure() {
  const { selectedCompanyId } = useCompany();
  const primaryAgent = usePrimaryAgentPresentation(selectedCompanyId);
  const primaryAgentId = primaryAgent?.primaryAgentId ?? null;
  const { setBreadcrumbs } = useBreadcrumbs();
  const { openNewAgent } = useDialogActions();
  const { isMobile } = useSidebar();
  const { enabled: chatEnabled } = useAgentChatEnabled();

  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [reportingLineAgentId, setReportingLineAgentId] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());
  const registerRow = useCallback((id: string, element: HTMLButtonElement | null) => {
    if (element) rowRefs.current.set(id, element);
    else rowRefs.current.delete(id);
  }, []);

  const boardAccessQuery = useBoardAccessQuery({ staleTime: 30_000 });
  const canEditReportingLine = selectedCompanyId
    ? evaluateBoardAccessPermission(
        boardAccessQuery.data,
        selectedCompanyId,
        "agents:configure",
      ) !== "denied"
    : false;

  const orgQuery = useQuery({
    queryKey: queryKeys.org(selectedCompanyId!),
    queryFn: () => agentsApi.org(selectedCompanyId!),
    enabled: !!selectedCompanyId,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const agentsQuery = useQuery({
    ...companyAgentsQuery(selectedCompanyId!),
    enabled: !!selectedCompanyId,
    refetchInterval: 5_000,
    refetchOnWindowFocus: true,
  });
  const orgView = useQueryView(orgQuery);
  const agentsView = useQueryView(agentsQuery);
  usePageContentReady(
    !selectedCompanyId ||
      (isQueryViewSettled(orgView.kind) && isQueryViewSettled(agentsView.kind)),
    null,
    { enabled: Boolean(selectedCompanyId) },
  );

  const liveRunsQuery = useCompanyLiveRunsQuery(selectedCompanyId);
  const liveRunsByAgent = useMemo(
    () => indexLiveRunsByAgent(liveRunsQuery.data),
    [liveRunsQuery.data],
  );
  const liveIssueIds = useMemo(() => {
    const ids = new Set<string>();
    for (const runs of liveRunsByAgent.values()) {
      for (const run of runs) {
        if (run.issueId) ids.add(run.issueId);
      }
    }
    return [...ids].sort();
  }, [liveRunsByAgent]);
  const issueTitlesQuery = useQuery({
    queryKey: ["fructa-structure-issue-titles", selectedCompanyId, liveIssueIds],
    queryFn: async ({ signal }) => {
      const summaries: IssueSummary[] = [];
      for (let start = 0; start < liveIssueIds.length; start += ISSUE_SUMMARIES_MAX_IDS) {
        summaries.push(
          ...(await issuesApi.summaries(
            selectedCompanyId!,
            liveIssueIds.slice(start, start + ISSUE_SUMMARIES_MAX_IDS),
            { signal },
          )),
        );
      }
      return summaries;
    },
    enabled: Boolean(selectedCompanyId && liveIssueIds.length),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const issuesById = useMemo(
    () => new Map((issueTitlesQuery.data ?? []).map((issue) => [issue.id, issue])),
    [issueTitlesQuery.data],
  );

  const tree = useMemo(
    () => buildStructureTree(orgQuery.data ?? [], agentsQuery.data ?? []),
    [orgQuery.data, agentsQuery.data],
  );
  const nodesById = useMemo(() => indexStructureNodes(tree), [tree]);
  const agentsById = useMemo(
    () => new Map((agentsQuery.data ?? []).map((agent) => [agent.id, agent])),
    [agentsQuery.data],
  );
  const filtered = useMemo(() => filterStructureTree(tree, query), [tree, query]);
  const searching = query.trim().length > 0;
  const liveAgentSets = useMemo(() => {
    const running = new Set<string>();
    const queued = new Set<string>();
    for (const [agentId, runs] of liveRunsByAgent) {
      for (const run of runs) {
        if (run.status === "running") running.add(agentId);
        else if (run.status === "queued") queued.add(agentId);
      }
    }
    return { running, queued };
  }, [liveRunsByAgent]);
  const stats = useMemo(
    () => collectStructureStats(tree, liveAgentSets.running, liveAgentSets.queued),
    [tree, liveAgentSets],
  );
  const todayRange = useMemo(() => {
    const ymd = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const start = new Date();
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    return { from: ymd(start), to: ymd(end) };
  }, []);
  const spendTodayQuery = useQuery({
    queryKey: ["fructa-structure-spend-today", selectedCompanyId, todayRange.from],
    queryFn: () => costsApi.summary(selectedCompanyId!, todayRange.from, todayRange.to),
    enabled: Boolean(selectedCompanyId),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const treeViewNodes = searching ? filtered.nodes : tree;
  const visibleNodeIds = useMemo(
    () => visibleStructureNodeIds(treeViewNodes, collapsed),
    [treeViewNodes, collapsed],
  );

  const parentsById = useMemo(() => indexStructureParents(tree), [tree]);

  useEffect(() => {
    setBreadcrumbs([{ label: "Fructa Structure" }]);
  }, [setBreadcrumbs]);

  useEffect(() => {
    setSelectedId((previous) =>
      previous && nodesById.has(previous) ? previous : tree[0]?.id ?? null,
    );
  }, [nodesById, tree]);

  // Reveal matches that live under a branch the viewer had collapsed, and
  // follow the first match when the previous selection is filtered out.
  useEffect(() => {
    if (!searching) return;
    const ids = collectStructureNodeIds(filtered.nodes);
    setCollapsed((previous) => {
      let changed = false;
      const next = new Set(previous);
      for (const id of ids) {
        if (next.delete(id)) changed = true;
      }
      return changed ? next : previous;
    });
    const visible = new Set(ids);
    const firstMatch = firstMatchedStructureNodeId(filtered.nodes);
    if (firstMatch) {
      setSelectedId((previous) => (previous && visible.has(previous) ? previous : firstMatch));
    }
  }, [searching, filtered.nodes]);

  useEffect(() => {
    if (!isMobile) setMobileDetailOpen(false);
  }, [isMobile]);

  function expandLineage(managerId: string | null) {
    if (!managerId) return;
    const lineage = new Set<string>([managerId]);
    let current = agentsById.get(managerId);
    while (current?.reportsTo && !lineage.has(current.reportsTo)) {
      lineage.add(current.reportsTo);
      current = agentsById.get(current.reportsTo);
    }
    setCollapsed((previous) => {
      let changed = false;
      const next = new Set(previous);
      for (const id of lineage) {
        if (next.delete(id)) changed = true;
      }
      return changed ? next : previous;
    });
  }

  function revealAgent(id: string) {
    setSelectedId(id);
    const ancestors = new Set<string>();
    const visited = new Set<string>([id]);
    let current = agentsById.get(id);
    while (current?.reportsTo && !visited.has(current.reportsTo)) {
      ancestors.add(current.reportsTo);
      visited.add(current.reportsTo);
      current = agentsById.get(current.reportsTo);
    }
    if (ancestors.size === 0) return;
    setCollapsed((previous) => {
      let changed = false;
      const next = new Set(previous);
      for (const ancestorId of ancestors) {
        if (next.delete(ancestorId)) changed = true;
      }
      return changed ? next : previous;
    });
  }

  function selectAgent(id: string) {
    revealAgent(id);
    if (isMobile) setMobileDetailOpen(true);
  }

  function toggleNode(id: string) {
    const collapsing = !collapsed.has(id);
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    if (!collapsing) return;
    // Keep the detail panel on a visible crew member when its branch closes.
    setSelectedId((previous) => {
      if (!previous || previous === id) return previous;
      for (let parent = parentsById.get(previous); parent; parent = parentsById.get(parent)) {
        if (parent === id) return id;
      }
      return previous;
    });
  }

  function moveFocusToRow(id: string) {
    const element = rowRefs.current.get(id);
    if (!element) return;
    element.focus();
    setSelectedId(id);
  }

  function handleRowKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    node: StructureNode,
  ) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const index = visibleNodeIds.indexOf(node.id);
      if (index === -1) return;
      const targetId = visibleNodeIds[index + (event.key === "ArrowDown" ? 1 : -1)];
      if (targetId) moveFocusToRow(targetId);
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      if (node.children.length === 0) return;
      if (collapsed.has(node.id)) {
        setCollapsed((previous) => {
          const next = new Set(previous);
          next.delete(node.id);
          return next;
        });
        return;
      }
      const firstChild = node.children[0];
      if (firstChild) moveFocusToRow(firstChild.id);
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (node.children.length > 0 && !collapsed.has(node.id)) {
        toggleNode(node.id);
        return;
      }
      const parentId = parentsById.get(node.id);
      if (parentId) moveFocusToRow(parentId);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const targetId =
        event.key === "Home"
          ? visibleNodeIds[0]
          : visibleNodeIds[visibleNodeIds.length - 1];
      if (targetId) moveFocusToRow(targetId);
    }
  }

  if (!selectedCompanyId) {
    return <EmptyState icon={GitBranch} message="Select an organization to view its structure." />;
  }

  // Keep a loaded structure on screen through a failed refetch; only a real
  // failure, or an outage before the first load, replaces the page.
  if (
    orgView.kind === "loading" ||
    orgView.kind === "reconnecting" ||
    agentsView.kind === "loading" ||
    agentsView.kind === "reconnecting"
  ) {
    return <PageSkeleton variant="list" />;
  }
  if (orgView.kind === "error" || agentsView.kind === "error") {
    const failedView = orgView.kind === "error" ? orgView : agentsView;
    return (
      <QueryErrorState
        size="page"
        error={failedView.error}
        action="load the fructa structure"
        onRetry={() => {
          if (orgView.kind === "error") orgView.retry();
          if (agentsView.kind === "error") agentsView.retry();
        }}
        retrying={orgView.isFetching || agentsView.isFetching}
      />
    );
  }

  if (tree.length === 0) {
    return (
      <EmptyState
        icon={GitBranch}
        title="No crew yet"
        message="Add your first crew member to start building the fructa structure."
        action="New Agent"
        onAction={openNewAgent}
      />
    );
  }

  const selectedNode = (selectedId ? nodesById.get(selectedId) : undefined) ?? tree[0] ?? null;
  const activeId =
    selectedNode && visibleNodeIds.includes(selectedNode.id)
      ? selectedNode.id
      : visibleNodeIds[0] ?? null;
  const reportingLineAgent = reportingLineAgentId
    ? agentsById.get(reportingLineAgentId) ?? null
    : null;
  const reportingLineNode = reportingLineAgentId
    ? nodesById.get(reportingLineAgentId) ?? null
    : null;
  const detail = selectedNode ? (
    <StructureDetail
      node={selectedNode}
      primaryAgentId={primaryAgentId}
      agentsById={agentsById}
      nodesById={nodesById}
      liveRunsByAgent={liveRunsByAgent}
      issuesById={issuesById}
      chatEnabled={chatEnabled}
      canEditReportingLine={canEditReportingLine}
      onEditReportingLine={setReportingLineAgentId}
      onSelect={revealAgent}
    />
  ) : null;

  return (
    <div className="fructa-structure space-y-4">
      <div
        data-canonical-toolbar="fructa-structure"
        role="toolbar"
        aria-label="Fructa structure controls"
        className="flex flex-wrap items-center gap-3"
      >
        <ToolbarSearch
          query={query}
          onQueryChange={setQuery}
          label="Search fructa structure"
          placeholder="Find a crew member…"
        />
        {searching && (
          <span role="status" className="text-xs text-muted-foreground">
            {filtered.matchCount} {filtered.matchCount === 1 ? "match" : "matches"}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="Crew"
          value={stats.total}
          detail={`${stats.roots} top-level`}
          icon={Users}
        />
        <StatTile
          label="Total spend today"
          value={formatCents(spendTodayQuery.data?.spendCents ?? 0)}
          detail={
            spendTodayQuery.data && spendTodayQuery.data.eventCount > 0
              ? `${spendTodayQuery.data.eventCount} runs billed`
              : "No spend yet"
          }
          icon={DollarSign}
        />
        <StatTile
          label="Live now"
          value={stats.live}
          detail={
            stats.live > 0
              ? stats.queued > 0
                ? `${stats.queued} queued`
                : "Working"
              : stats.queued > 0
                ? `${stats.queued} queued`
                : "All quiet"
          }
          icon={Activity}
          tone={stats.live > 0 ? "live" : undefined}
        />
        <StatTile
          label="Paused"
          value={stats.paused}
          detail={
            stats.error > 0
              ? `${Math.max(0, stats.total - stats.live - stats.queued - stats.paused - stats.error)} idle · ${stats.error} error`
              : `${Math.max(0, stats.total - stats.live - stats.queued - stats.paused)} idle`
          }
          icon={Moon}
          tone={stats.paused > 0 ? "paused" : undefined}
        />
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <section
          aria-label="Crew hierarchy"
          className="min-w-0 flex-1 rounded-lg border border-border bg-card/40"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5 sm:px-4">
            <div className="flex items-center gap-2">
              <GitBranch className="size-4 text-muted-foreground" aria-hidden />
              <h2 className="text-sm font-semibold text-foreground">Reporting structure</h2>
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">
              {searching
                ? `${filtered.matchCount} ${filtered.matchCount === 1 ? "match" : "matches"}`
                : `${stats.total} crew · ${stats.reportingLines} ${stats.reportingLines === 1 ? "line" : "lines"}`}
            </span>
          </div>

          <div className="p-3 sm:px-3 sm:py-4">
            {searching && filtered.nodes.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                <SearchX className="size-5 text-muted-foreground" aria-hidden />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    No crew match “{query.trim()}”
                  </p>
                  <p className="text-xs text-muted-foreground">Try a name, role or title.</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setQuery("")}>
                  Clear search
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto pb-1">
                <StructureBranch
                  nodes={filtered.nodes}
                  primaryAgentId={primaryAgentId}
                  selectedId={selectedNode?.id ?? null}
                  activeId={activeId}
                  collapsedIds={collapsed}
                  liveRunsByAgent={liveRunsByAgent}
                  issuesById={issuesById}
                  onSelect={selectAgent}
                  onToggle={toggleNode}
                  registerRow={registerRow}
                  onRowKeyDown={handleRowKeyDown}
                />
              </div>
            )}

            <p
              id="fructa-structure-tree-help"
              className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground"
            >
              Reporting lines come from each crew member&apos;s{" "}
              <span className="text-foreground/80">Reports to</span> setting. Select someone to
              inspect their line, live state and current work. Arrow keys move through the tree;
              Right expands, Left collapses.
            </p>
          </div>
        </section>

        {!isMobile && selectedNode && detail && (
          <aside
            aria-label={`${selectedNode.name} details`}
            className="md:sticky md:top-4 md:w-(--sz-336px) md:shrink-0"
          >
            <div key={selectedNode.id}>{detail}</div>
          </aside>
        )}
      </div>

      {reportingLineAgent && selectedCompanyId ? (
        <ReportingLineDialog
          key={reportingLineAgent.id}
          open
          onOpenChange={(open) => {
            if (!open) setReportingLineAgentId(null);
          }}
          companyId={selectedCompanyId}
          agent={reportingLineAgent}
          node={reportingLineNode}
          agents={agentsQuery.data ?? []}
          onMoved={expandLineage}
        />
      ) : null}

      <Sheet
        open={isMobile && mobileDetailOpen}
        onOpenChange={(open) => setMobileDetailOpen(open)}
      >
        <SheetContent side="bottom" className="max-h-[82dvh] overflow-y-auto p-0">
          <SheetTitle className="sr-only">
            {selectedNode ? `${selectedNode.name} details` : "Crew member details"}
          </SheetTitle>
          <SheetDescription className="sr-only">
            Reporting line, live state and current work for this crew member.
          </SheetDescription>
          <div className="p-3 pr-11">
            {selectedNode && detail}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
