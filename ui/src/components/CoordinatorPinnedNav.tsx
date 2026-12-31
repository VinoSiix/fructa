import { type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Project } from "@fructa/shared";
import { RecentTaskNavItem } from "./RecentTaskNavItem";
import { SidebarNavItem } from "./SidebarNavItem";
import { SidebarProjectTasks } from "./SidebarProjectTasks";
import { AnimatedPinIcon } from "./NavigationPinButton";

export type PinnedNavigationItem = { key: string; label: string } & (
  | { project: Pick<Project, "id" | "companyId" | "name"> }
  | { project?: never; to: string; icon: ReactNode; task?: { id: string; identifier: string | null; isUnreadForMe?: boolean } }
);

function PinnedItem({ item, userId, onUnpin }: { item: PinnedNavigationItem; userId?: string | null; onUnpin: (key: string) => void }) {
  const rowClassName = "design-sidebar-item design-sidebar-pinned-item";
  const row = (primary: ReactNode) => <div className="design-sidebar-pinned-row relative">
    {primary}
    <button type="button" aria-label={`Unpin ${item.label}`} title={`Unpin ${item.label}`}
      onMouseDown={event => event.stopPropagation()} onClick={() => onUnpin(item.key)}
      className="absolute right-10 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-none pointer-coarse:opacity-100"><AnimatedPinIcon pinned className="size-3.5" /></button>
  </div>;
  // Pinned rows were always rendered through the dnd wrapper with `disabled`
  // (no drag handle, no drag events), so the plain row keeps the exact sidebar
  // DOM while dnd-kit stays out of the sidebar's startup chunk graph.
  if (item.project) {
    return <SidebarProjectTasks project={item.project} userId={userId} className={rowClassName}
      renderRow={toggle => row(toggle)} />;
  }
  const link = { to: item.to, label: item.label, iconNode: item.icon, className: rowClassName };
  return row(item.task ? <RecentTaskNavItem {...link} task={item.task} /> : <SidebarNavItem {...link} />);
}

/** Coordinator sidebar pinned rows: enter/exit animation only — rows are not drag-sortable. */
export function CoordinatorPinnedNav({ items, userId, onUnpin }: {
  items: PinnedNavigationItem[]; userId?: string | null; onUnpin: (key: string) => void;
}) {
  return <AnimatePresence initial={false}>
    {items.map(item => (
      <motion.div
        key={item.key}
        initial={{ opacity: 0, height: 0, marginTop: -2, y: -4 }}
        animate={{ opacity: 1, height: "auto", marginTop: 0, y: 0 }}
        exit={{ opacity: 0, height: 0, marginTop: -2, y: -6 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-hidden"
      >
        <PinnedItem item={item} userId={userId} onUnpin={onUnpin} />
      </motion.div>
    ))}
  </AnimatePresence>;
}
