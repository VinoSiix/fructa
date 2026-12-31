import {
  AGENT_ROLE_LABELS,
  characterStateForAgent,
  type Agent,
  type CharacterState,
  type IssueSummary,
} from "@fructa/shared";
import type { OrgNode } from "../../api/agents";
import type { LiveRunForIssue } from "../../api/heartbeats";

/**
 * Pure model for the Fructa Structure view.
 *
 * The reporting hierarchy comes from the company org endpoint while agent
 * details (crew appearance, title, harness, heartbeat) come from the shared
 * company roster. Live runs and issue summaries add what each crew member is
 * working on right now. Nothing here invents data for production paths.
 */
export interface StructureNode {
  id: string;
  name: string;
  role: string;
  status: string;
  agent: Agent | null;
  depth: number;
  children: StructureNode[];
  /** All reports below this node, at any depth. */
  descendants: number;
  /** True when a search matched this node directly (ancestors are kept for context). */
  matched: boolean;
}

const roleLabels: Record<string, string> = AGENT_ROLE_LABELS;

export function structureRoleLabel(role: string): string {
  return roleLabels[role] ?? role;
}

export function structureStatusLabel(status: string): string {
  return (status === "active" ? "idle" : status).replace(/_/g, " ");
}

/**
 * The crew drawing that matches what the agent is doing right now. Only a
 * running turn counts as working; a queued turn is still waiting to start,
 * and a paused crew member stays asleep even if work is queued for it.
 */
export function structureCharacterState(
  status: string,
  runningRunCount: number,
  queuedRunCount = 0,
): CharacterState {
  if (runningRunCount > 0) return "working";
  if (status === "error") return "confused";
  if (status === "paused" || status === "terminated") return "sleepy";
  if (queuedRunCount > 0) return "thinking";
  return characterStateForAgent(status);
}

export function structureRunCounts(
  runs: readonly LiveRunForIssue[] | undefined,
): { running: number; queued: number } {
  let running = 0;
  let queued = 0;
  for (const run of runs ?? []) {
    if (run.status === "running") running += 1;
    else if (run.status === "queued") queued += 1;
  }
  return { running, queued };
}

/** Short summary of running vs queued turns for the detail panel. */
export function structureRunSummaryLabel(running: number, queued: number): string | null {
  if (running === 0 && queued === 0) return null;
  if (running > 0 && queued > 0) return `${running} running · ${queued} queued`;
  return running > 0 ? `${running} running` : `${queued} queued`;
}

export function buildStructureTree(
  roots: readonly OrgNode[],
  agents: readonly Agent[],
): StructureNode[] {
  const agentsById = new Map(agents.map((agent) => [agent.id, agent]));
  const build = (node: OrgNode, depth: number): StructureNode => {
    const children = node.reports.map((child) => build(child, depth + 1));
    const descendants = children.reduce((total, child) => total + 1 + child.descendants, 0);
    return {
      id: node.id,
      name: node.name,
      role: node.role,
      status: node.status,
      agent: agentsById.get(node.id) ?? null,
      depth,
      children,
      descendants,
      matched: false,
    };
  };
  return roots.map((root) => build(root, 0));
}

export function indexStructureNodes(roots: readonly StructureNode[]): Map<string, StructureNode> {
  const nodes = new Map<string, StructureNode>();
  const visit = (node: StructureNode) => {
    nodes.set(node.id, node);
    node.children.forEach(visit);
  };
  roots.forEach(visit);
  return nodes;
}

function matchesTerms(node: StructureNode, terms: readonly string[]): boolean {
  const text = [
    node.name,
    node.role,
    structureRoleLabel(node.role),
    node.agent?.title,
    node.agent?.status ?? node.status,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase();
  return terms.every((term) => text.includes(term));
}

export interface StructureSearchResult {
  nodes: StructureNode[];
  matchCount: number;
}

/** Filter the hierarchy while keeping the reporting line to every match. */
export function filterStructureTree(
  roots: readonly StructureNode[],
  query: string,
): StructureSearchResult {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return { nodes: [...roots], matchCount: 0 };
  let matchCount = 0;
  const visit = (node: StructureNode): StructureNode | null => {
    const direct = matchesTerms(node, terms);
    const children = node.children
      .map(visit)
      .filter((child): child is StructureNode => child !== null);
    if (!direct && children.length === 0) return null;
    if (direct) matchCount += 1;
    return { ...node, children, matched: direct };
  };
  return {
    nodes: roots.map(visit).filter((node): node is StructureNode => node !== null),
    matchCount,
  };
}

/**
 * Crew members who can become the manager of `agentId`. Terminated agents,
 * the agent itself and everyone below it are excluded: choosing any of them
 * would either restore a stale account or create a reporting loop.
 */
export function structureManagerCandidates(
  agents: readonly Agent[],
  agentId: string,
  node: StructureNode | null | undefined,
): Agent[] {
  const excluded = new Set<string>([agentId]);
  if (node) {
    const stack = [...node.children];
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (excluded.has(current.id)) continue;
      excluded.add(current.id);
      stack.push(...current.children);
    }
  }
  return agents
    .filter((agent) => agent.status !== "terminated" && !excluded.has(agent.id))
    .sort((left, right) => left.name.localeCompare(right.name));
}

/** First direct search match in depth-first order, skipping context ancestors. */
export function firstMatchedStructureNodeId(roots: readonly StructureNode[]): string | null {
  const visit = (node: StructureNode): string | null => {
    if (node.matched) return node.id;
    for (const child of node.children) {
      const match = visit(child);
      if (match) return match;
    }
    return null;
  };
  for (const root of roots) {
    const match = visit(root);
    if (match) return match;
  }
  return null;
}

export function collectStructureNodeIds(roots: readonly StructureNode[]): string[] {
  const ids: string[] = [];
  const visit = (node: StructureNode) => {
    ids.push(node.id);
    node.children.forEach(visit);
  };
  roots.forEach(visit);
  return ids;
}

/** Only nodes with reports can be collapsed. */
export function expandableStructureNodeIds(roots: readonly StructureNode[]): string[] {
  const ids: string[] = [];
  const visit = (node: StructureNode) => {
    if (node.children.length > 0) ids.push(node.id);
    node.children.forEach(visit);
  };
  roots.forEach(visit);
  return ids;
}

/**
 * Node ids the viewer can see right now, in depth-first tree order. Collapsed
 * branches keep their root but hide their reports, which matches the rendered
 * tree and drives roving keyboard focus.
 */
export function visibleStructureNodeIds(
  roots: readonly StructureNode[],
  collapsedIds: ReadonlySet<string>,
): string[] {
  const ids: string[] = [];
  const visit = (node: StructureNode) => {
    ids.push(node.id);
    if (node.children.length > 0 && !collapsedIds.has(node.id)) {
      node.children.forEach(visit);
    }
  };
  roots.forEach(visit);
  return ids;
}

/** Parent id for every node that has one, used by keyboard navigation. */
export function indexStructureParents(roots: readonly StructureNode[]): Map<string, string> {
  const parents = new Map<string, string>();
  const visit = (node: StructureNode, parentId: string | null) => {
    if (parentId) parents.set(node.id, parentId);
    node.children.forEach((child) => visit(child, node.id));
  };
  roots.forEach((root) => visit(root, null));
  return parents;
}

export interface StructureStats {
  total: number;
  roots: number;
  reportingLines: number;
  levels: number;
  active: number;
  paused: number;
  error: number;
  live: number;
  queued: number;
}

export function collectStructureStats(
  roots: readonly StructureNode[],
  runningAgentIds: ReadonlySet<string>,
  queuedAgentIds: ReadonlySet<string> = new Set(),
): StructureStats {
  let total = 0;
  let reportingLines = 0;
  let maxDepth = -1;
  let active = 0;
  let paused = 0;
  let error = 0;
  let live = 0;
  let queued = 0;
  const visit = (node: StructureNode) => {
    total += 1;
    reportingLines += node.children.length;
    maxDepth = Math.max(maxDepth, node.depth);
    const status = node.agent?.status ?? node.status;
    if (status === "active" || status === "running" || status === "idle") active += 1;
    else if (status === "paused") paused += 1;
    else if (status === "error") error += 1;
    if (runningAgentIds.has(node.id)) live += 1;
    // Queued counts crew waiting to start, so it never double-counts a live
    // crew member that also has another turn queued behind its running one.
    else if (queuedAgentIds.has(node.id)) queued += 1;
    node.children.forEach(visit);
  };
  roots.forEach(visit);
  return {
    total,
    roots: roots.length,
    reportingLines,
    levels: total > 0 ? maxDepth + 1 : 0,
    active,
    paused,
    error,
    live,
    queued,
  };
}

export function indexLiveRunsByAgent(
  runs: readonly LiveRunForIssue[] | undefined,
): Map<string, LiveRunForIssue[]> {
  const byAgent = new Map<string, LiveRunForIssue[]>();
  for (const run of runs ?? []) {
    if (run.status !== "running" && run.status !== "queued") continue;
    const existing = byAgent.get(run.agentId);
    if (existing) existing.push(run);
    else byAgent.set(run.agentId, [run]);
  }
  return byAgent;
}

export function currentWorkLabel(
  runs: readonly LiveRunForIssue[] | undefined,
  issuesById: ReadonlyMap<string, Pick<IssueSummary, "title" | "identifier">>,
): string | null {
  const run = runs?.find((candidate) => candidate.status === "running") ?? runs?.[0];
  if (!run) return null;
  const issue = run.issueId ? issuesById.get(run.issueId) : undefined;
  if (issue) {
    return issue.identifier ? `${issue.identifier} · ${issue.title}` : issue.title;
  }
  const message = run.currentStatusMessage?.trim();
  if (message) return message;
  return run.status === "queued" ? "Waiting to start" : "Working";
}
