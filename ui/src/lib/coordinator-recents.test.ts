import { describe, expect, it } from "vitest";
import type { Project } from "@fructa/shared";
import type { RecentTaskEntry } from "./recent-tasks";
import {
  buildCoordinatorRecents,
  recordProjectRecentVisit,
  type CoordinatorProjectVisits,
} from "./coordinator-recents";

const makeProject = (id: string, updatedAt: number): Project => ({
  id,
  companyId: "company-1",
  urlKey: id,
  goalId: null,
  goalIds: [],
  goals: [],
  name: `Project ${id}`,
  description: null,
  status: "in_progress",
  leadAgentId: null,
  targetDate: null,
  color: null,
  icon: null,
  env: null,
  pauseReason: null,
  pausedAt: null,
  executionWorkspacePolicy: null,
  codebase: {
    workspaceId: null,
    repoUrl: null,
    repoRef: null,
    defaultRef: null,
    repoName: null,
    localFolder: null,
    managedFolder: "",
    effectiveLocalFolder: "",
    origin: "managed_checkout",
  },
  workspaces: [],
  primaryWorkspace: null,
  archivedAt: null,
  createdAt: new Date(1_000),
  updatedAt: new Date(updatedAt),
});

const makeTask = (id: string, recordedAt: number): RecentTaskEntry => ({
  id,
  companyId: "company-1",
  title: `Task ${id}`,
  identifier: `PAP-${id}`,
  status: "todo",
  recordedAt,
});

describe("CoordinatorSidebar Recents ordering", () => {
  it("seeds an unseen project by updatedAt and keeps the entry stable on revisit", () => {
    const scope = "company-1:user-1";
    const initial: CoordinatorProjectVisits = { scope, entries: {} };
    const project = makeProject("proj-1", 5_000);

    const first = recordProjectRecentVisit(initial, scope, project, 10_000);
    expect(first).toEqual({ scope, entries: { "proj-1": 5_000 } });

    // Revisiting/clicking the same project must not bump its timestamp or replace state.
    const revisit = recordProjectRecentVisit(first, scope, project, 20_000);
    expect(revisit).toBe(first);
    expect(revisit.entries["proj-1"]).toBe(5_000);

    // Falls back to `now` when updatedAt is epoch 0 / invalid.
    const noTimestamp = makeProject("proj-no-ts", 0);
    const second = recordProjectRecentVisit(first, scope, noTimestamp, 15_000);
    expect(second.entries["proj-no-ts"]).toBe(15_000);
    expect(recordProjectRecentVisit(second, scope, noTimestamp, 25_000)).toBe(second);

    // Switching scopes clears prior scope entries.
    const otherScope = recordProjectRecentVisit(second, "company-2:user-1", project, 30_000);
    expect(otherScope).toEqual({ scope: "company-2:user-1", entries: { "proj-1": 5_000 } });
  });

  it("interleaves tasks and projects by activity without re-sorting on click", () => {
    const scope = "company-1:user-1";
    const projectA = makeProject("proj-a", 1_500);
    const projectB = makeProject("proj-b", 3_500);
    let projectVisits: CoordinatorProjectVisits = { scope, entries: {} };
    projectVisits = recordProjectRecentVisit(projectVisits, scope, projectA, 9_000);
    projectVisits = recordProjectRecentVisit(projectVisits, scope, projectB, 9_100);

    const tasks = [makeTask("task-new", 4_000), makeTask("task-old", 1_000)];

    const beforeClick = buildCoordinatorRecents({
      recentTasks: tasks,
      projects: [projectA, projectB],
      projectVisits,
      scope,
    });
    expect(beforeClick.map((item) => `${item.kind}:${item.id}`)).toEqual([
      "task:task-new",
      "project:proj-b",
      "project:proj-a",
      "task:task-old",
    ]);

    // Clicking an older project does not move it to the top.
    projectVisits = recordProjectRecentVisit(projectVisits, scope, projectA, 99_000);
    const afterClick = buildCoordinatorRecents({
      recentTasks: tasks,
      projects: [projectA, projectB],
      projectVisits,
      scope,
    });
    expect(afterClick.map((item) => `${item.kind}:${item.id}`)).toEqual(
      beforeClick.map((item) => `${item.kind}:${item.id}`),
    );

    // Real activity on a task or project moves that item to the top.
    const afterActivity = buildCoordinatorRecents({
      recentTasks: [makeTask("task-new", 4_000), makeTask("task-old", 6_000)],
      projects: [makeProject("proj-a", 7_000), projectB],
      projectVisits,
      scope,
    });
    expect(afterActivity.map((item) => `${item.kind}:${item.id}`)).toEqual([
      "project:proj-a",
      "task:task-old",
      "task:task-new",
      "project:proj-b",
    ]);
  });

  it("ignores other scopes, tolerates invalid project timestamps, and scans large collections linearly", () => {
    const scope = "company-1:user-1";
    const recentTasks = Array.from({ length: 150 }, (_, index) =>
      makeTask(`task-${index}`, 10_000 + index * 3 + 1),
    );
    const projects = Array.from({ length: 150 }, (_, index) =>
      makeProject(`proj-${index}`, 10_000 + index * 3 + 2),
    );
    const projectVisits: CoordinatorProjectVisits = {
      scope,
      entries: Object.fromEntries(projects.map((project, index) => [project.id, 10_000 + index * 3 + 2])),
    };

    let reads = 0;
    const maxReads = (recentTasks.length + projects.length) * 3;
    const bounded = <T,>(items: T[]): T[] =>
      new Proxy(items, {
        get(target, property, receiver) {
          if (typeof property === "string" && /^\d+$/.test(property)) {
            reads += 1;
            if (reads > maxReads) {
              throw new Error(`Recents builder exceeded linear read budget (${reads} > ${maxReads})`);
            }
          }
          return Reflect.get(target, property, receiver);
        },
      });

    const sorted = buildCoordinatorRecents({
      recentTasks: bounded(recentTasks),
      projects: bounded(projects),
      projectVisits,
      scope,
    });
    expect(sorted).toHaveLength(300);
    expect(reads).toBeLessThanOrEqual(maxReads);
    expect(sorted[0]).toMatchObject({ kind: "project", id: "proj-149" });
    expect(sorted.at(-1)).toMatchObject({ kind: "task", id: "task-0", time: 10_001 });
    for (let index = 1; index < sorted.length; index += 1) {
      expect(sorted[index - 1]!.time).toBeGreaterThanOrEqual(sorted[index]!.time);
    }

    // An invalid project timestamp falls back to the recorded visit time.
    const invalidTimestamp = buildCoordinatorRecents({
      recentTasks: [],
      projects: [{ ...makeProject("proj-invalid", 1_000), updatedAt: new Date("invalid") }],
      projectVisits: { scope, entries: { "proj-invalid": 5_000 } },
      scope,
    });
    expect(invalidTimestamp).toHaveLength(1);
    expect(invalidTimestamp[0]).toMatchObject({ kind: "project", id: "proj-invalid", time: 5_000 });

    const largePinnedKeys = new Set<string>();
    for (let index = 0; index < 150; index += 2) {
      largePinnedKeys.add(`task:company-1:task-${index}`);
      largePinnedKeys.add(`project:company-1:proj-${index}`);
    }

    reads = 0;
    const filtered = buildCoordinatorRecents({
      recentTasks: bounded(recentTasks),
      projects: bounded(projects),
      projectVisits,
      scope,
      pinnedKeys: largePinnedKeys,
    });
    expect(filtered).toHaveLength(150);
    expect(reads).toBeLessThanOrEqual(maxReads);
    expect(filtered[0]).toMatchObject({ kind: "project", id: "proj-149" });
    expect(filtered.at(-1)).toMatchObject({ kind: "task", id: "task-1", time: 10_004 });
    for (const item of filtered) {
      const index = Number(item.id.split("-")[1]);
      expect(index % 2).toBe(1);
    }
    for (let index = 1; index < filtered.length; index += 1) {
      expect(filtered[index - 1]!.time).toBeGreaterThanOrEqual(filtered[index]!.time);
    }

    const wrongScope = buildCoordinatorRecents({
      recentTasks: [],
      projects,
      projectVisits,
      scope: "company-2:user-1",
    });
    expect(wrongScope).toEqual([]);
  });

  it("excludes pinned tasks and projects without hiding items pinned in other companies", () => {
    const scope = "company-1:user-1";
    const pinnedProject = makeProject("proj-pinned", 4_500);
    const unpinnedProject = makeProject("proj-open", 2_500);
    let projectVisits: CoordinatorProjectVisits = { scope, entries: {} };
    projectVisits = recordProjectRecentVisit(projectVisits, scope, pinnedProject, 9_000);
    projectVisits = recordProjectRecentVisit(projectVisits, scope, unpinnedProject, 9_100);

    const pinnedTask = makeTask("11111111-1111-4111-8111-111111111111", 5_000);
    const unpinnedTask = makeTask("22222222-2222-4222-8222-222222222222", 1_500);

    // The company-2 keys must NOT hide the company-1 items they resemble.
    const pinnedKeys = new Set([
      "task:company-1:11111111-1111-4111-8111-111111111111",
      "project:company-1:proj-pinned",
      "task:company-2:22222222-2222-4222-8222-222222222222",
      "project:company-2:proj-open",
    ]);

    const result = buildCoordinatorRecents({
      recentTasks: [pinnedTask, unpinnedTask],
      projects: [pinnedProject, unpinnedProject],
      projectVisits,
      scope,
      pinnedKeys,
    });

    expect(result.map((item) => `${item.kind}:${item.id}`)).toEqual([
      "project:proj-open",
      "task:22222222-2222-4222-8222-222222222222",
    ]);
  });
});
