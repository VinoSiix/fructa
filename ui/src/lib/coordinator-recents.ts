import type { Project } from "@fructa/shared";
import { projectPinKey, taskPinKey } from "./navigation-pin-keys";
import { parseRecentActivityTimestamp, type RecentTaskEntry } from "./recent-tasks";

export interface CoordinatorProjectVisits {
  scope: string;
  entries: Record<string, number>;
}

// Recents lists tasks and visited projects only; agent chats are deliberately
// never surfaced here. The former chat rows and their `chats`/`agents` params
// were unreachable production code - the sole caller (CoordinatorSidebar) fed
// them an empty constant - and were removed as dead code (loop pass 26).
// Agent pinning lives in the conversation sidebar's pinned-navigation surface.
export type CoordinatorRecentItem =
  | { kind: "task"; id: string; time: number; task: RecentTaskEntry }
  | { kind: "project"; id: string; time: number; project: Project };

export function recordProjectRecentVisit(
  previous: CoordinatorProjectVisits,
  scope: string,
  project: Pick<Project, "id" | "updatedAt">,
  now = Date.now(),
): CoordinatorProjectVisits {
  const scopedEntries = previous.scope === scope ? previous.entries : {};
  if (previous.scope === scope && Object.prototype.hasOwnProperty.call(scopedEntries, project.id)) {
    return previous;
  }
  const seededAt = parseRecentActivityTimestamp(project.updatedAt) ?? now;
  return {
    scope,
    entries: { ...scopedEntries, [project.id]: seededAt },
  };
}

export function buildCoordinatorRecents({
  recentTasks,
  projects,
  projectVisits,
  scope,
  pinnedKeys,
}: {
  recentTasks: readonly RecentTaskEntry[];
  projects: readonly Project[];
  projectVisits: CoordinatorProjectVisits;
  scope: string;
  pinnedKeys?: ReadonlySet<string>;
}): CoordinatorRecentItem[] {
  const taskRows: CoordinatorRecentItem[] = [];
  for (const task of recentTasks) {
    if (pinnedKeys?.has(taskPinKey(task.companyId, task.id))) continue;
    taskRows.push({
      kind: "task",
      id: task.id,
      time: task.recordedAt,
      task,
    });
  }
  const projectRows: CoordinatorRecentItem[] = [];
  if (projectVisits.scope === scope) {
    for (const project of projects) {
      if (!Object.prototype.hasOwnProperty.call(projectVisits.entries, project.id)) continue;
      if (pinnedKeys?.has(projectPinKey(project))) continue;
      const recordedTime = projectVisits.entries[project.id]!;
      const updatedTime = parseRecentActivityTimestamp(project.updatedAt);
      projectRows.push({
        kind: "project",
        id: project.id,
        time: updatedTime !== null ? Math.max(recordedTime, updatedTime) : recordedTime,
        project,
      });
    }
  }
  return [...taskRows, ...projectRows].sort((a, b) => b.time - a.time);
}
