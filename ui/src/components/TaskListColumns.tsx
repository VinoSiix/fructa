import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { allTaskListColumns, defaultTaskListColumns, taskListColumnStart, taskListColumns, type TaskListColumnId } from "../lib/task-list";
import { CellMarquee } from "./CellMarquee";
import { FlyoutAppearanceProvider, FlyoutHeader, FlyoutOptions } from "./ui/flyout";
import { useHorizontalScrollEdges } from "@/hooks/useHorizontalScrollEdges";

export { taskListColumns } from "../lib/task-list";
export type { TaskListColumnId, TaskListSort } from "../lib/task-list";

/** Shared with TaskListColumnHeader, which renders the sortable column row inside this context. */
export const ColumnContext = createContext({ columns: defaultTaskListColumns, order: allTaskListColumns });
export const useTaskListColumns = () => useContext(ColumnContext).columns;

function columnLayout(visibleColumns: readonly TaskListColumnId[], hasControls: boolean): CSSProperties {
  const columns = visibleColumns.map(id => taskListColumns.find(column => column.id === id)!);
  const hasTitle = visibleColumns.includes("task");
  const leadingWidth = hasTitle ? "var(--task-list-column-status)" : "var(--task-row-control-size)";
  const widths = columns.flatMap(column => column.id === "task" ? [leadingWidth, "var(--task-list-column-title-min)"] : [column.width]);
  const tracks = columns.flatMap(column => column.id === "task" ? [leadingWidth, "minmax(var(--task-list-column-title-min), 1fr)"] : [column.width]);
  if (!hasTitle) { widths.unshift(leadingWidth); tracks.unshift(`minmax(${leadingWidth}, 1fr)`); }
  return {
    "--task-list-columns": tracks.join(" "),
    "--task-list-task-start": hasTitle ? taskListColumnStart(visibleColumns, "task") : 1,
    "--task-list-min-width": `calc(${widths.join(" + ")} + var(--task-row-gap) * ${widths.length - 1} + var(--task-row-padding-inline) * 2${hasControls ? " + var(--task-list-controls-width)" : ""})`,
    "--task-list-controls-space": hasControls ? "var(--task-list-controls-width)" : "var(--task-list-no-controls-space)",
  } as CSSProperties;
}

/** Shared collection viewport: fades only the edges with content beyond them. */
export function TaskListViewport({ children, footer, visibleColumns = defaultTaskListColumns, columnOrder = allTaskListColumns, controls }: {
  children: ReactNode;
  footer?: ReactNode;
  visibleColumns?: readonly TaskListColumnId[];
  columnOrder?: readonly TaskListColumnId[];
  controls?: ReactNode;
}) {
  const { scrollRef, contentRef, edges } = useHorizontalScrollEdges();
  const orderedColumns = columnOrder.filter(id => visibleColumns.includes(id));

  return (
    <ColumnContext.Provider value={{ columns: orderedColumns, order: columnOrder }}>
      <div data-slot="task-list-viewport" data-overflow-left={edges.left} data-overflow-right={edges.right} className="task-list-viewport" style={columnLayout(orderedColumns, Boolean(controls))}>
        <div ref={scrollRef} role="region" aria-label="Task list columns" tabIndex={0} className="task-list-columns-scroll">
          <div ref={contentRef} className="task-list-columns-content">
            <div role="table" aria-label="Task list">{children}</div>
            {footer}
          </div>
        </div>
        {controls ? <div className="task-list-header-controls">{controls}</div> : null}
      </div>
    </ColumnContext.Provider>
  );
}

const detailColumns = taskListColumns.filter(column => column.id !== "task");
type DetailColumn = Exclude<(typeof detailColumns)[number]["id"], "taskId">;

/** Values are resolved by the collection; names remain separate from avatar presentation. */
export type TaskRowColumnValues = Partial<Record<Exclude<DetailColumn, "createdBy" | "assignee">, ReactNode>> & {
  createdBy?: string | null;
  assignee?: string | null;
  assigneeAvatar?: ReactNode;
};

/** Compact refresh variant; the existing inbox picker uses legacy column IDs. */
export function TaskListColumnSettings({ visibleColumns, onVisibleColumnsChange, onColumnOrderChange, onResetDefaults }: {
  visibleColumns: readonly TaskListColumnId[];
  onVisibleColumnsChange: (columns: readonly TaskListColumnId[]) => void;
  onColumnOrderChange?: (columns: readonly TaskListColumnId[]) => void;
  onResetDefaults?: () => void;
}) {
  const { order } = useContext(ColumnContext);
  return (
    <FlyoutAppearanceProvider><DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-xs" className="task-list-settings-trigger" aria-label="Columns"><Ellipsis aria-hidden /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="task-list-options" aria-label="Columns">
        <DropdownMenuLabel asChild><FlyoutHeader className="task-list-options-heading">Columns</FlyoutHeader></DropdownMenuLabel>
        <FlyoutOptions className="task-list-options-items">
          {order.map(id => (
            <DropdownMenuCheckboxItem
              key={id}
              className="task-list-options-item"
              checked={visibleColumns.includes(id)}
              disabled={visibleColumns.length === 1 && visibleColumns.includes(id)}
              onSelect={event => event.preventDefault()}
              onCheckedChange={checked => onVisibleColumnsChange(order.filter(column => column === id ? checked === true : visibleColumns.includes(column)))}
            >
              {taskListColumns.find(column => column.id === id)!.label}
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuItem className="task-list-options-reset" onSelect={event => { event.preventDefault(); onColumnOrderChange?.(allTaskListColumns); onVisibleColumnsChange(defaultTaskListColumns); onResetDefaults?.(); }}>Reset defaults</DropdownMenuItem>
        </FlyoutOptions>
      </DropdownMenuContent>
    </DropdownMenu></FlyoutAppearanceProvider>
  );
}

export function TaskRowColumnCells({ identifier, values }: { identifier: string; values: TaskRowColumnValues }) {
  const columns = useTaskListColumns();
  if (!detailColumns.some(column => columns.includes(column.id))) return null;
  return (
    <span data-slot="task-row-columns" className="task-row-columns">
      {columns.filter(id => id !== "task").map(id => (
        <span key={id} role="cell" data-column={id} data-marquee-cell={id} className="task-row-column" style={{ gridColumn: taskListColumnStart(columns, id) }}>
          {id === "assignee" && values.assigneeAvatar ? (
            <span className="flex min-w-0 items-center gap-1.5">
              {values.assigneeAvatar}
              <CellMarquee cell={id}>{values.assignee ?? "—"}</CellMarquee>
            </span>
          ) : <CellMarquee cell={id}>{id === "taskId" ? identifier : values[id] ?? "—"}</CellMarquee>}
        </span>
      ))}
    </span>
  );
}
