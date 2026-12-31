import { useCallback, useContext, useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "./ui/button";
import { ColumnContext } from "./TaskListColumns";
import { reorderTaskListColumns, taskListColumns, taskListColumnStart, type TaskListColumnId, type TaskListSort } from "../lib/task-list";
import type { TaskListColumnHeaderDnd, TaskListColumnHeaderProps } from "./TaskListColumnHeaderDnd";

type TaskListColumnHeaderDndComponent = typeof TaskListColumnHeaderDnd;

let cachedDndHeader: TaskListColumnHeaderDndComponent | null = null;
let loadingDndHeader: Promise<TaskListColumnHeaderDndComponent> | null = null;

function loadTaskListColumnHeaderDnd(): Promise<TaskListColumnHeaderDndComponent> {
  if (cachedDndHeader) return Promise.resolve(cachedDndHeader);
  if (!loadingDndHeader) {
    loadingDndHeader = import("./TaskListColumnHeaderDnd").then((mod) => {
      const header = mod.TaskListColumnHeaderDnd;
      cachedDndHeader = header;
      return header;
    });
  }
  return loadingDndHeader;
}

export function resetTaskListColumnHeaderDndForTests() {
  cachedDndHeader = null;
  loadingDndHeader = null;
}

/**
 * The column header row is part of the default list render, but the
 * pointer-drag reorder affordance is interaction-gated (the SortablePinnedList
 * pattern): the @dnd-kit stack (~54 KB raw) is imported only once the user
 * reaches a header button - hover, press, or keyboard focus - so plain list
 * visits stay dnd-free. Sorting and Alt+Arrow reordering are native and work
 * in both tiers; when the drag tier loads it takes over the row and hands
 * keyboard focus back to the same column button.
 */
function PlainColumnHeader({ id, label, start, sort, onSortChange, onColumnOrderChange, helpId, activate }: {
  id: TaskListColumnId;
  label: string;
  start: number;
  sort?: TaskListSort;
  onSortChange?: (sort: TaskListSort) => void;
  onColumnOrderChange?: (columns: readonly TaskListColumnId[]) => void;
  helpId: string;
  activate: (columnId: TaskListColumnId, preserveFocus: boolean) => void;
}) {
  const { columns, order } = useContext(ColumnContext);
  const active = sort?.column === id;
  const direction = active && sort.direction === "ascending" ? "descending" : "ascending";
  return (
    <span
      role="columnheader"
      data-column={id}
      aria-colspan={id === "task" ? 2 : undefined}
      aria-sort={active ? sort.direction : "none"}
      style={{ gridColumn: `${start} / span ${id === "task" ? 2 : 1}` }}
    >
      {onSortChange || onColumnOrderChange ? (
        <Button
          type="button" variant="ghost" size="sm" className="task-list-sort-button"
          data-active={active || undefined} data-reorderable={Boolean(onColumnOrderChange)}
          aria-label={onSortChange ? `${label}: sort ${direction}` : label}
          aria-describedby={onColumnOrderChange ? helpId : undefined}
          aria-keyshortcuts={onColumnOrderChange ? "Alt+ArrowLeft Alt+ArrowRight" : undefined}
          onClick={() => onSortChange?.({ column: id, direction })}
          onKeyDown={event => {
            if (!onColumnOrderChange || !event.altKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
            event.preventDefault();
            const target = columns[columns.indexOf(id) + (event.key === "ArrowLeft" ? -1 : 1)];
            if (target) onColumnOrderChange(reorderTaskListColumns(order, id, target));
          }}
          onPointerEnter={() => activate(id, false)}
          onPointerDown={() => activate(id, false)}
          onFocus={() => activate(id, true)}
        >
          <span>{label}</span>
          {active ? sort.direction === "ascending"
            ? <ArrowUp className="size-3" data-slot="task-list-sort-direction" aria-hidden />
            : <ArrowDown className="size-3" data-slot="task-list-sort-direction" aria-hidden /> : null}
        </Button>
      ) : label}
    </span>
  );
}

export function TaskListColumnHeader({ sort, onSortChange, onColumnOrderChange }: TaskListColumnHeaderProps) {
  const { columns } = useContext(ColumnContext);
  const helpId = useId();
  const [DndHeader, setDndHeader] = useState<TaskListColumnHeaderDndComponent | null>(() => cachedDndHeader);
  const pendingFocusColumnRef = useRef<TaskListColumnId | null>(null);

  const activate = useCallback((columnId: TaskListColumnId, preserveFocus: boolean) => {
    if (DndHeader || !onColumnOrderChange || columns.length <= 1) return;
    if (preserveFocus) pendingFocusColumnRef.current = columnId;
    // The cached value is a component function: wrap it so React does not treat it as an updater.
    void loadTaskListColumnHeaderDnd().then((header) => setDndHeader(() => header));
  }, [DndHeader, onColumnOrderChange, columns.length]);

  if (DndHeader) {
    return <DndHeader sort={sort} onSortChange={onSortChange} onColumnOrderChange={onColumnOrderChange} restoreFocusColumn={pendingFocusColumnRef.current ?? undefined} />;
  }
  return (
    <>
      <span id={helpId} className="sr-only">Drag to reorder columns, or use Alt plus Left or Right Arrow. Click to sort.</span>
      <div role="row" data-slot="task-list-column-header" className="task-list-column-header">
        {!columns.includes("task") ? <span role="columnheader" aria-label="Task hierarchy" /> : null}
        {columns.map(id => <PlainColumnHeader key={id} id={id} label={taskListColumns.find(column => column.id === id)!.label} start={taskListColumnStart(columns, id)} sort={sort} onSortChange={onSortChange} onColumnOrderChange={onColumnOrderChange} helpId={helpId} activate={activate} />)}
      </div>
    </>
  );
}