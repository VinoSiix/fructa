import { describe, expect, it } from "vitest";
import type { Agent, IssueSummary } from "@fructa/shared";
import type { OrgNode } from "../../api/agents";
import type { LiveRunForIssue } from "../../api/heartbeats";
import {
  buildStructureTree,
  collectStructureNodeIds,
  collectStructureStats,
  currentWorkLabel,
  expandableStructureNodeIds,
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
} from "./model";

function agentFixture(overrides: Partial<Agent> & Pick<Agent, "id" | "name">): Agent {
  return {
    companyId: "company-1",
    urlKey: overrides.name.toLowerCase(),
    role: "engineer",
    title: null,
    icon: null,
    status: "idle",
    reportsTo: null,
    capabilities: null,
    adapterType: "process",
    adapterConfig: {},
    runtimeConfig: {},
    budgetMonthlyCents: 0,
    spentMonthlyCents: 0,
    pauseReason: null,
    pausedAt: null,
    permissions: { canCreateAgents: false } as Agent["permissions"],
    lastHeartbeatAt: null,
    metadata: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  } as Agent;
}

function runFixture(overrides: Partial<LiveRunForIssue> & Pick<LiveRunForIssue, "id" | "agentId">): LiveRunForIssue {
  return {
    status: "running",
    invocationSource: "assignment",
    triggerDetail: null,
    startedAt: null,
    finishedAt: null,
    createdAt: new Date(0).toISOString(),
    agentName: "Agent",
    adapterType: "process",
    ...overrides,
  } as LiveRunForIssue;
}

const orgFixture: OrgNode[] = [
  {
    id: "ceo",
    name: "Apple",
    role: "ceo",
    status: "idle",
    reports: [
      {
        id: "cto",
        name: "Banana",
        role: "cto",
        status: "idle",
        reports: [
          { id: "eng", name: "Pear", role: "engineer", status: "idle", reports: [] },
          { id: "qa", name: "Avocado", role: "qa", status: "paused", reports: [] },
        ],
      },
      { id: "designer", name: "Peach", role: "designer", status: "error", reports: [] },
    ],
  },
];

const agentsFixture: Agent[] = [
  agentFixture({ id: "ceo", name: "Apple", role: "ceo", title: "Chief Executive" }),
  agentFixture({ id: "cto", name: "Banana", role: "cto", reportsTo: "ceo" }),
  agentFixture({ id: "eng", name: "Pear", role: "engineer", title: "Platform Builder", reportsTo: "cto", status: "active" }),
  agentFixture({ id: "qa", name: "Avocado", role: "qa", reportsTo: "cto", status: "paused" }),
  agentFixture({ id: "designer", name: "Peach", role: "designer", reportsTo: "ceo", status: "error" }),
];

describe("Fructa Structure model", () => {
  it("builds a hierarchy from org nodes and pairs each node with its real agent record", () => {
    const tree = buildStructureTree(orgFixture, agentsFixture);

    expect(tree).toHaveLength(1);
    expect(tree[0]?.id).toBe("ceo");
    expect(tree[0]?.agent?.title).toBe("Chief Executive");
    expect(tree[0]?.descendants).toBe(4);
    expect(tree[0]?.children[0]?.depth).toBe(1);
    expect(tree[0]?.children[0]?.descendants).toBe(2);
    expect(tree[0]?.children[0]?.children[1]?.agent?.status).toBe("paused");

    const nodes = indexStructureNodes(tree);
    expect(nodes.get("qa")?.name).toBe("Avocado");
    expect(nodes.get("missing")).toBeUndefined();
  });

  it("filters by name, title and role while keeping the reporting line to each match", () => {
    const tree = buildStructureTree(orgFixture, agentsFixture);

    const byTitle = filterStructureTree(tree, "platform builder");
    expect(byTitle.matchCount).toBe(1);
    expect(byTitle.nodes.map((node) => node.id)).toEqual(["ceo"]);
    expect(byTitle.nodes[0]?.children.map((node) => node.id)).toEqual(["cto"]);
    expect(byTitle.nodes[0]?.children[0]?.children.map((node) => node.id)).toEqual(["eng"]);
    expect(byTitle.nodes[0]?.children[0]?.children[0]?.matched).toBe(true);
    expect(byTitle.nodes[0]?.matched).toBe(false);

    const byRole = filterStructureTree(tree, "qa");
    expect(byRole.matchCount).toBe(1);
    expect(byRole.nodes[0]?.children[0]?.children[0]?.id).toBe("qa");

    const multiple = filterStructureTree(tree, "pear avocado");
    expect(multiple.matchCount).toBe(0);

    const all = filterStructureTree(tree, "pear");
    expect(all.matchCount).toBe(1);
    expect(firstMatchedStructureNodeId(all.nodes)).toBe("eng");
    expect(firstMatchedStructureNodeId(byTitle.nodes)).toBe("eng");
    expect(firstMatchedStructureNodeId(filterStructureTree(tree, "   ").nodes)).toBeNull();

    const empty = filterStructureTree(tree, "   ");
    expect(empty.matchCount).toBe(0);
    expect(empty.nodes).toHaveLength(1);
  });

  it("collects the ids that expand/collapse and search control", () => {
    const tree = buildStructureTree(orgFixture, agentsFixture);
    const expandable = expandableStructureNodeIds(tree);
    expect(expandable).toEqual(["ceo", "cto"]);

    const allIds = collectStructureNodeIds(tree);
    expect(allIds).toEqual(["ceo", "cto", "eng", "qa", "designer"]);
  });
  it("lists visible nodes in tree order and honors collapsed branches", () => {
    const tree = buildStructureTree(orgFixture, agentsFixture);

    expect(visibleStructureNodeIds(tree, new Set())).toEqual([
      "ceo",
      "cto",
      "eng",
      "qa",
      "designer",
    ]);
    expect(visibleStructureNodeIds(tree, new Set(["cto"]))).toEqual(["ceo", "cto", "designer"]);
    expect(visibleStructureNodeIds(tree, new Set(["ceo", "cto"]))).toEqual(["ceo"]);
    // Collapsing a leaf has no effect on visibility.
    expect(visibleStructureNodeIds(tree, new Set(["eng"]))).toEqual([
      "ceo",
      "cto",
      "eng",
      "qa",
      "designer",
    ]);
    expect(visibleStructureNodeIds([], new Set())).toEqual([]);
  });

  it("maps each node to its parent for keyboard navigation", () => {
    const tree = buildStructureTree(orgFixture, agentsFixture);
    const parents = indexStructureParents(tree);

    expect(parents.get("ceo")).toBeUndefined();
    expect(parents.get("cto")).toBe("ceo");
    expect(parents.get("designer")).toBe("ceo");
    expect(parents.get("eng")).toBe("cto");
    expect(parents.get("qa")).toBe("cto");
  });

  it("summarizes real crew counts, depth, statuses and live runs", () => {
    const tree = buildStructureTree(orgFixture, agentsFixture);
    const stats = collectStructureStats(tree, new Set(["eng", "cto"]), new Set(["qa", "eng"]));

    expect(stats).toEqual({
      total: 5,
      roots: 1,
      reportingLines: 4,
      levels: 3,
      active: 3,
      paused: 1,
      error: 1,
      live: 2,
      queued: 1,
    });
    expect(collectStructureStats(tree, new Set(["eng", "cto"]))).toMatchObject({
      live: 2,
      queued: 0,
    });
  });

  it("maps agent status and live runs to crew drawings", () => {
    expect(structureCharacterState("idle", 0)).toBe("idle");
    expect(structureCharacterState("active", 0)).toBe("idle");
    expect(structureCharacterState("running", 0)).toBe("working");
    expect(structureCharacterState("error", 0)).toBe("confused");
    expect(structureCharacterState("paused", 0)).toBe("sleepy");
    expect(structureCharacterState("paused", 1)).toBe("working");
    // A queued turn has not started: paused crew stays asleep, active crew
    // looks like it is waiting rather than working, and errors stay visible.
    expect(structureCharacterState("paused", 0, 1)).toBe("sleepy");
    expect(structureCharacterState("idle", 0, 1)).toBe("thinking");
    expect(structureCharacterState("active", 0, 2)).toBe("thinking");
    expect(structureCharacterState("error", 0, 1)).toBe("confused");
  });

  it("counts running and queued runs separately", () => {
    expect(structureRunCounts(undefined)).toEqual({ running: 0, queued: 0 });
    expect(
      structureRunCounts([
        runFixture({ id: "run-1", agentId: "eng", status: "running" }),
        runFixture({ id: "run-2", agentId: "eng", status: "queued" }),
        runFixture({ id: "run-3", agentId: "eng", status: "finished" }),
        runFixture({ id: "run-4", agentId: "eng", status: "queued" }),
      ]),
    ).toEqual({ running: 1, queued: 2 });

    expect(structureRunSummaryLabel(0, 0)).toBeNull();
    expect(structureRunSummaryLabel(2, 0)).toBe("2 running");
    expect(structureRunSummaryLabel(0, 1)).toBe("1 queued");
    expect(structureRunSummaryLabel(1, 2)).toBe("1 running · 2 queued");
  });

  it("groups live runs by agent and ignores historical runs", () => {
    const runs = indexLiveRunsByAgent([
      runFixture({ id: "run-1", agentId: "eng", status: "running" }),
      runFixture({ id: "run-2", agentId: "eng", status: "queued" }),
      runFixture({ id: "run-3", agentId: "qa", status: "finished" }),
      runFixture({ id: "run-4", agentId: "cto", status: "running" }),
    ]);

    expect(runs.get("eng")?.map((run) => run.id)).toEqual(["run-1", "run-2"]);
    expect(runs.get("qa")).toBeUndefined();
    expect(runs.get("cto")).toHaveLength(1);
  });

  it("describes current work from the live task or status message", () => {
    const issues = new Map<string, Pick<IssueSummary, "title" | "identifier">>([
      ["issue-1", { title: "Ship structure view", identifier: "FRUCTA-12" }],
    ]);

    expect(currentWorkLabel([], issues)).toBeNull();
    expect(
      currentWorkLabel(
        [runFixture({ id: "run-1", agentId: "eng", issueId: "issue-1" })],
        issues,
      ),
    ).toBe("FRUCTA-12 · Ship structure view");
    expect(
      currentWorkLabel(
        [runFixture({ id: "run-2", agentId: "eng", issueId: "unknown-issue", currentStatusMessage: "Reading the repo" })],
        issues,
      ),
    ).toBe("Reading the repo");
    expect(
      currentWorkLabel(
        [runFixture({ id: "run-3", agentId: "eng", status: "queued" })],
        issues,
      ),
    ).toBe("Waiting to start");
    // Running work wins over a queued turn even if the queued one arrives first.
    expect(
      currentWorkLabel(
        [
          runFixture({ id: "run-4", agentId: "eng", status: "queued", issueId: "issue-1" }),
          runFixture({ id: "run-5", agentId: "eng", status: "running", currentStatusMessage: "Editing the tree" }),
        ],
        issues,
      ),
    ).toBe("Editing the tree");
  });

  it("offers every active crew member as a manager except self and own reports", () => {
    const tree = buildStructureTree(orgFixture, agentsFixture);
    const ctoNode = indexStructureNodes(tree).get("cto") ?? null;

    // Banana cannot report to itself or to its own reports (Pear, Avocado),
    // and a terminated crew member is not offered.
    const candidates = structureManagerCandidates(
      [
        ...agentsFixture,
        agentFixture({ id: "retired", name: "Retired", status: "terminated" }),
      ],
      "cto",
      ctoNode,
    );
    expect(candidates.map((agent) => agent.id)).toEqual(["ceo", "designer"]);

    // A manager outside the tree still excludes the agent itself.
    expect(
      structureManagerCandidates(agentsFixture, "eng", null).map((agent) => agent.id),
    ).toEqual(["ceo", "qa", "cto", "designer"]);
  });

  it("renders role and status labels from real conventions", () => {
    expect(structureRoleLabel("cto")).toBe("CTO");
    expect(structureRoleLabel("custom-role")).toBe("custom-role");
    expect(structureStatusLabel("active")).toBe("idle");
    expect(structureStatusLabel("pending_approval")).toBe("pending approval");
  });
});
