import { useContext, useId, useLayoutEffect, useRef } from "react";
import { DndContext, PointerSensor, closestCenter, pointerWithin, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "./ui/button";
import { ColumnContext } from "./TaskListColumns";
import { reorderTaskListColumns, taskListColumns, taskListColumnStart, type TaskListColumnId, type TaskListSort } from "../lib/task-list";

export type TaskListColumnHeaderProps = {
  sort?: TaskListSort;
  onSortChange?: (sort: TaskListSort) => void;
  onColumnOrderChange?: (columns: readonly TaskListColumnId[]) => void;
};

/**
 * Drag-reorder tier of the task-list column header, loaded on demand by
 * TaskListColumnHeader (the SortablePinnedList pattern): the @dnd-kit stack
 * stays out of plain list visits until the user actually reaches a header
 * button. The row markup mirrors the plain tier exactly so the swap is
 * invisible apart from dnd-kit's own attributes and transforms.
 */
function SortableColumnHeader({ id, label, start, sort, onSortChange, onColumnOrderChange, helpId }: {
  id: TaskListColumnId;
  label: string;
  start: number;
  sort?: TaskListSort;
  onSortChange?: (sort: TaskListSort) => void;
  onColumnOrderChange?: (columns: readonly TaskListColumnId[]) => void;
  helpId: string;
}) {
  const { columns, order } = useContext(ColumnContext);
  const sortable = useSortable({ id, disabled: !onColumnOrderChange, transition: null });
  const active = sort?.column === id;
  const direction = active && sort.direction === "ascending" ? "descending" : "ascending";
  return (
    <span
      ref={sortable.setNodeRef}
      role="columnheader"
      data-column={id}
      data-dragging={sortable.isDragging || undefined}
      aria-colspan={id === "task" ? 2 : undefined}
      aria-sort={active ? sort.direction : "none"}
      style={{
        gridColumn: `${start} / span ${id === "task" ? 2 : 1}`,
        transform: sortable.transform ? CSS.Translate.toString({ ...sortable.transform, y: 0 }) : undefined,
      }}
    >
      {onSortChange || onColumnOrderChange ? (
        <Button
          ref={sortable.setActivatorNodeRef}
          {...sortable.attributes}
          {...sortable.listeners}
          type="button" variant="ghost" size="sm" className="task-list-sort-button"
          data-active={active || undefined} data-reorderable={Boolean(onColumnOrderChange)}
          data-sortable-column-id={id}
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

export function TaskListColumnHeaderDnd({ sort, onSortChange, onColumnOrderChange, restoreFocusColumn }: TaskListColumnHeaderProps & { restoreFocusColumn?: TaskListColumnId }) {
  const { columns, order } = useContext(ColumnContext);
  const helpId = useId();
  const rowRef = useRef<HTMLDivElement>(null);
  // The plain tier may hand off keyboard focus when it swaps out; refocus the same column button.
  useLayoutEffect(() => {
    if (!restoreFocusColumn) return;
    rowRef.current?.querySelector<HTMLButtonElement>(`button[data-sortable-column-id="${restoreFocusColumn}"]`)?.focus();
  }, [restoreFocusColumn]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  return (
    <DndContext sensors={sensors} collisionDetection={args => {
      const targets = pointerWithin(args);
      return targets.length ? targets : closestCenter(args);
    }} onDragEnd={({ active, over }) => {
      if (over) onColumnOrderChange?.(reorderTaskListColumns(order, active.id as TaskListColumnId, over.id as TaskListColumnId));
    }} accessibility={{
      screenReaderInstructions: { draggable: "Click to sort. Drag horizontally to reorder, or use Alt plus Left or Right Arrow." },
      // Keep dnd-kit's live region out of the task table's owned children.
      container: typeof document !== "undefined" ? document.body : undefined,
    }}>
      <span id={helpId} className="sr-only">Drag to reorder columns, or use Alt plus Left or Right Arrow. Click to sort.</span>
      <SortableContext items={[...columns]} strategy={horizontalListSortingStrategy}>
        <div ref={rowRef} role="row" data-slot="task-list-column-header" className="task-list-column-header">
          {!columns.includes("task") ? <span role="columnheader" aria-label="Task hierarchy" /> : null}
          {columns.map(id => <SortableColumnHeader key={id} id={id} label={taskListColumns.find(column => column.id === id)!.label} start={taskListColumnStart(columns, id)} sort={sort} onSortChange={onSortChange} onColumnOrderChange={onColumnOrderChange} helpId={helpId} />)}
        </div>
      </SortableContext>
    </DndContext>
  );
}