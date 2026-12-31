/** Structural subset of a task-list item needed to expand a match to its ancestors. */
type TaskHierarchyNode = { issue: { id: string; parentId?: string | null } };

/** Keep matching subtasks in their hierarchy without pulling in unrelated siblings. */
export function includeTaskListAncestors<T extends TaskHierarchyNode>(
  items: readonly T[],
  matches: readonly T[],
): T[] {
  const byId = new Map(items.map(item => [item.issue.id, item]));
  const included = new Set<string>();
  for (const match of matches) {
    let item: T | undefined = match;
    while (item && !included.has(item.issue.id)) {
      included.add(item.issue.id);
      item = item.issue.parentId ? byId.get(item.issue.parentId) : undefined;
    }
  }
  return items.filter(item => included.has(item.issue.id));
}