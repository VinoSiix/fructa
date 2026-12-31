import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Inbox, Boxes, CircleCheck, Compass, Database, Folder, History, LayoutDashboard, MessageCircle, MoreHorizontal, Network, Repeat, Search, Settings, SquarePen, Unplug, type LucideIcon } from "lucide-react";
import type { Agent, IssueSummary, Project } from "@fructa/shared";
import { instanceSettingsApi } from "@/api/instanceSettings";
import { queryKeys } from "@/lib/queryKeys";
import { useCoordinatorAttentionCount } from "@/hooks/useCoordinatorAttentionCount";
import { useChatInitialLoadSettled } from "@/hooks/useChatInitialLoadSettled";
import { useInboxMinePrefetchHandlers } from "@/hooks/useInboxMineIssues";
import { useAgentChatNavigation } from "@/hooks/useAgentChatNavigation";
import { useResponsibilitiesEnabled } from "@/hooks/useResponsibilitiesEnabled";
import { useRecentTasks } from "@/hooks/useRecentTasks";
import { useRecentTaskOpenWarmup } from "@/hooks/useRecentTaskOpenWarmup";
import { projectPinKey, usePinnedNavigation } from "@/hooks/usePinnedNavigation";
import { useDialogActions } from "@/context/DialogContext";
import { useSidebar } from "@/context/SidebarContext";
import {
  buildCoordinatorRecents,
  recordProjectRecentVisit,
  type CoordinatorProjectVisits,
} from "@/lib/coordinator-recents";
import type { RecentTaskEntry } from "@/lib/recent-tasks";
import { Link, useLocation } from "@/lib/router";
import { agentRouteRef, cn, projectRouteRef } from "@/lib/utils";
import { SidebarCompanyMenu } from "./SidebarCompanyMenu";
import { SidebarNavItem } from "./SidebarNavItem";
import { RecentTaskNavItem, recentTaskPathRef } from "./RecentTaskNavItem";
import { SidebarSection } from "./SidebarSection";
import { TruncatedTextMarqueeProvider } from "./TruncatedText";
import { useScrollbarWhileScrolling } from "./side-panel/use-scrollbar-while-scrolling";
import { Flyout, FlyoutContent, FlyoutTrigger, FlyoutAppearanceProvider } from "./ui/flyout";
import { Button } from "./ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { StatusIcon } from "./StatusIcon";
import { taskStatusIconProps } from "@/lib/task-status-presentation";
import { uiRefresh } from "@/lib/ui-refresh";
import { AgentAvatar } from "./AgentAvatar";
import { agentChatPinKey } from "./AgentChatPin";
import { taskPinKey } from "@/lib/navigation-pin-keys";
import type { PinnedNavigationItem } from "./CoordinatorPinnedNav";
import { companyProjectsQuery } from "@/lib/company-projects-query";
import { NavigationPinButton, type PinControls } from "./NavigationPinButton";
import { SidebarProjectTasks } from "./SidebarProjectTasks";

// The pinned nav is the sidebar's only motion/react consumer and renders only
// when the person has pinned navigation items (the default "/apps" pin is
// filtered out), so it loads with its own chunk instead of pulling the motion
// runtime into every route that loads the sidebar: the motion/react bindings
// (~76 KB raw / ~22 KB br) plus, on routes without the metric count-up, the
// framer-motion core (~65 KB raw). Rows never animate on first mount
// (AnimatePresence initial={false}), so the null fallback hides nothing.
const CoordinatorPinnedNav = lazy(() =>
  import("./CoordinatorPinnedNav").then((module) => ({ default: module.CoordinatorPinnedNav })));

const NO_AGENTS: readonly Agent[] = [];
const NO_PROJECTS: readonly Project[] = [];
const NO_RECENT_TASKS: never[] = [];
const TASK_PIN_ID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const moreDestinations = [
  { label: "Search", to: "/search", icon: Search },
  { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
  { label: "Projects", to: "/projects", icon: Folder },
  { label: "Routines", to: "/routines", icon: Repeat },
  { label: "Artifacts", to: "/artifacts", icon: Boxes },
  { label: "Databases", to: "/records", icon: Database },
  { label: "Agents", to: "/agents/all", icon: Network },
  { label: "Skills", to: "/skills", icon: Boxes },
  { label: "Plugins", to: "/apps", icon: Unplug },
  { label: "Audit", to: "/activity", icon: History },
  { label: "Settings", to: "/settings", icon: Settings },
] as const;

export function buildPinnedNavigationItems(
  pins: readonly string[],
  agents: readonly Agent[],
  destinations: readonly { to: string; label: string; icon: LucideIcon }[],
  tasks: readonly IssueSummary[] = [],
  projects: readonly Project[] = [],
): PinnedNavigationItem[] {
  if (!pins.length) return [];
  const keys = new Set(pins);
  const items = new Map<string, PinnedNavigationItem>(destinations.map(item => [item.to, { key: item.to, to: item.to, label: item.label, icon: <item.icon className="size-4" /> }]));
  for (const agent of agents) {
    const key = agentChatPinKey(agent.companyId, agent.id);
    if (keys.has(key)) items.set(key, { key, to: `/agents/${encodeURIComponent(agent.id)}`, label: agent.name, icon: <AgentAvatar agent={agent} size={uiRefresh ? 24 : 16} /> });
  }
  for (const task of tasks) {
    const key = taskPinKey(task.companyId, task.id);
    if (keys.has(key)) items.set(key, { key, to: `/issues/${recentTaskPathRef(task)}`, label: task.title, icon: <StatusIcon {...taskStatusIconProps(task)} />, task });
  }
  for (const project of projects) {
    const key = projectPinKey(project);
    if (keys.has(key)) items.set(key, { key, label: project.name, project });
  }
  return pins.flatMap(key => {
    const item = items.get(key);
    return item ? [item] : [];
  });
}

type RecentTaskLink = Omit<RecentTaskEntry, "recordedAt">;

function RecentPinRow({ pinKey, label, pins, children }: { pinKey: string; label: string; pins: PinControls; children: ReactNode }) {
  if (!pins.canPin) return <>{children}</>;
  return <div className="design-sidebar-pin-target relative min-w-0">
    {children}
    <NavigationPinButton pinKey={pinKey} label={label} pins={pins} className="absolute right-3 top-1/2 size-7 -translate-y-1/2" />
  </div>;
}

function RecentTaskPinRow({ task, pins }: { task: RecentTaskLink; pins: PinControls }) {
  return <RecentPinRow pinKey={taskPinKey(task.companyId, task.id)} label={task.title} pins={pins}>
    <RecentTaskNavItem className="design-sidebar-item" task={task} label={task.title} iconNode={<StatusIcon {...taskStatusIconProps(task)} />} />
  </RecentPinRow>;
}

function RecentNavigationList({
  children,
  hasMore,
  onLoadMore,
}: {
  children: ReactNode;
  hasMore?: boolean;
  onLoadMore?: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const handleScroll = useScrollbarWhileScrolling();
  const loadMoreRef = useRef(onLoadMore);
  loadMoreRef.current = onLoadMore;
  const hasMoreRef = useRef(hasMore);
  hasMoreRef.current = hasMore;
  useLayoutEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport) return;
    const measure = () => {
      const remaining = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
      viewport.dataset.overflowTop = String(viewport.scrollTop > 1);
      viewport.dataset.overflowBottom = String(remaining > 1);
      if (hasMoreRef.current && viewport.scrollHeight > viewport.clientHeight && remaining <= 48) {
        loadMoreRef.current?.();
      }
    };
    measure();
    viewport.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(viewport);
    if (contentRef.current) observer?.observe(contentRef.current);
    return () => { viewport.removeEventListener("scroll", measure); observer?.disconnect(); };
  }, []);
  return <div ref={scrollRef} className="design-sidebar-recent-list scrollbar-while-scrolling" onScroll={handleScroll} role="region" aria-label="Recents" tabIndex={0}>
    <div ref={contentRef} className="design-sidebar-recent-content">
      {children}
      {hasMore && onLoadMore ? (
        <button
          type="button"
          onClick={onLoadMore}
          className="design-sidebar-item w-full text-left text-xs text-muted-foreground hover:text-foreground"
        >
          Show more
        </button>
      ) : null}
    </div>
  </div>;
}

/** The navigation is a view of the existing records; it never creates a chat
 * or task just because someone visits or switches agents. */
export function CoordinatorSidebar({ children }: { children?: ReactNode }) {
  const { companyId, userId, agents, session } = useAgentChatNavigation();
  const pinnedNavigation = usePinnedNavigation(userId);
  const pinnedTaskIds = useMemo(() => {
    if (!companyId || !session.isSuccess) return [];
    const prefix = taskPinKey(companyId, "");
    return pinnedNavigation.pins.flatMap(key => {
      if (!key.startsWith(prefix)) return [];
      const id = key.slice(prefix.length);
      return TASK_PIN_ID_PATTERN.test(id) ? [id] : [];
    });
  }, [companyId, pinnedNavigation.pins, session.isSuccess]);
  // Responsibilities (experimental) is home, named Dashboard, and leads Chat,
  // Tasks and Inbox. The classic dashboard leaves More: one Dashboard at a time.
  const { enabled: responsibilitiesHome } = useResponsibilitiesEnabled();
  const { data: experimentalSettings } = useQuery({
    queryKey: queryKeys.instance.experimentalSettings,
    queryFn: () => instanceSettingsApi.getExperimental(),
  });
  const showRecords = experimentalSettings?.enableRecords === true;
  const destinations = useMemo(
    () =>
      moreDestinations.filter((item) => {
        if (responsibilitiesHome && item.to === "/dashboard") return false;
        if (!showRecords && item.to === "/records") return false;
        return true;
      }),
    [responsibilitiesHome, showRecords],
  );
  const [moreOpen, setMoreOpen] = useState(false);
  const [recentsOpen, setRecentsOpen] = useState(true);
  const moreContentRef = useRef<HTMLDivElement>(null);
  const {
    entries: recentTasks,
    pinnedTasks,
    hasMore: hasMoreRecentTasks,
    loadMore: loadMoreRecentTasks,
  } = useRecentTasks({ companyId: session.isSuccess ? companyId : null, userId, pinnedTaskIds });
  const { isMobile, setSidebarOpen, sidebarCollapsed = false } = useSidebar();
  // Warm opens only while the Recents list is on screen. Switching between
  // agent chat threads keeps a stable navigation key so it does not tear down
  // and re-fire a background recent-task warmup.
  const location = useLocation();
  const recentWarmupNavigationKey = useMemo(() => {
    const chatsMatch = location.pathname.match(/^(\/[^/]+)?\/chats(?:\/.*)?$/);
    return chatsMatch ? `${chatsMatch[1] ?? ""}/chats` : location.pathname;
  }, [location.pathname]);
  useRecentTaskOpenWarmup({
    companyId,
    userId,
    tasks: session.isSuccess ? recentTasks : NO_RECENT_TASKS,
    navigationKey: recentWarmupNavigationKey,
  });
  const { openNewIssue } = useDialogActions();
  const tasksPrefetchHandlers = useInboxMinePrefetchHandlers(companyId, { userId, target: "issues" });
  const chatChromeReady = useChatInitialLoadSettled();
  const attentionCount = useCoordinatorAttentionCount(companyId);
  const { data: projects } = useQuery({ ...companyProjectsQuery(companyId!), enabled: !!companyId && chatChromeReady });
  const agentList = agents.data ?? NO_AGENTS;
  const projectList = projects ?? NO_PROJECTS;
  const orderedPins = useMemo(() => buildPinnedNavigationItems(pinnedNavigation.pins.filter(key => key !== "/apps"), agentList, destinations,
    pinnedTasks, session.isSuccess ? projectList : undefined), [pinnedNavigation.pins, agentList, destinations, pinnedTasks, projectList, session.isSuccess]);
  const pinnedKeys = useMemo(() => new Set(orderedPins.map(item => item.key)), [orderedPins]);
  // Only project IDs and activity timestamps are kept in memory. Labels and task lists
  // always come from the authorized API, scoped to the current person/company.
  const scope = `${companyId}:${userId}`;
  const [projectVisits, setProjectVisits] = useState<CoordinatorProjectVisits>({ scope, entries: {} });
  useEffect(() => {
    const ref = location.pathname.match(/\/projects\/([^/]+)/)?.[1];
    const project = projectList.find(item => item.id === ref || projectRouteRef(item) === ref);
    if (!project) return;
    setProjectVisits(previous => recordProjectRecentVisit(previous, scope, project));
  }, [location.pathname, projectList, scope]);
  // Recents lists tasks and visited projects only; agent chats are deliberately
  // never surfaced here (the dead chat pipeline was removed in loop pass 26 -
  // agent pinning lives in the conversation sidebar's pinned nav instead).
  const recents = useMemo(() => buildCoordinatorRecents({
    recentTasks,
    projects: projectList,
    projectVisits,
    scope,
    pinnedKeys,
  }), [recentTasks, projectList, projectVisits, scope, pinnedKeys]);
  const newTaskButton = <Button type="button" variant="ghost" className="design-sidebar-new-task rounded-lg" aria-label="New task" title={sidebarCollapsed ? "New task" : undefined} onClick={() => openNewIssue()}>
    <SquarePen aria-hidden />
    {!sidebarCollapsed ? <span className="truncate">New task</span> : null}
  </Button>;
  return <FlyoutAppearanceProvider><TruncatedTextMarqueeProvider><aside className="coordinator-sidebar design-sidebar w-full min-w-0">
    <div className={`design-sidebar-brand${sidebarCollapsed ? " justify-center gap-0.5 px-0.5" : ""}`}>
      <SidebarCompanyMenu compact={sidebarCollapsed} showChevron={false} />
      {!sidebarCollapsed ? (
        <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-sm" className="design-sidebar-search" aria-label="Global search" onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true, cancelable: true }))}><Search aria-hidden /></Button></TooltipTrigger><TooltipContent side="right">Search tasks, agents, projects</TooltipContent></Tooltip>
      ) : null}
    </div>
    <nav className="design-sidebar-navigation" aria-label="Workspace navigation">
      <div className="design-sidebar-primary">
        {newTaskButton}
        <div className="design-sidebar-primary mt-2">
          {responsibilitiesHome && <SidebarNavItem className="design-sidebar-item" to="/responsibilities" label="Dashboard" icon={Compass} />}
          <SidebarNavItem className="design-sidebar-item" to="/chats" label="Chat" icon={MessageCircle} />
          <SidebarNavItem to="/issues" label="Tasks" icon={CircleCheck} className="design-sidebar-item" linkHandlers={tasksPrefetchHandlers} />
          <SidebarNavItem
            className="design-sidebar-item"
            to="/decisions"
            label="Inbox"
            icon={Inbox}
            trailing={
              attentionCount > 0 ? (
                <span className="ml-auto flex shrink-0 items-center" aria-label={`${attentionCount} decisions`}>
                  <span className={cn("size-1.5 rounded-full", uiRefresh ? "bg-interactive" : "bg-primary")} aria-hidden="true" />
                </span>
              ) : null
            }
          />
          <SidebarNavItem className="design-sidebar-item" to="/structure" label="Structure" icon={Network} />
          {!sidebarCollapsed && orderedPins.length > 0 && (
            <Suspense fallback={null}>
              <CoordinatorPinnedNav key={`${companyId}:${userId}`} items={orderedPins} userId={userId} onUnpin={pinnedNavigation.toggle} />
            </Suspense>
          )}
        </div>
        <Flyout open={moreOpen} onOpenChange={setMoreOpen}>
          <FlyoutTrigger asChild><button type="button" aria-label="More workspace pages" title={sidebarCollapsed ? "More" : undefined} className="design-sidebar-item flex w-auto items-center gap-2.5 rounded-lg py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring"><MoreHorizontal className="size-4 shrink-0" />{!sidebarCollapsed ? <span>More</span> : null}</button></FlyoutTrigger>
          <FlyoutContent ref={moreContentRef} tabIndex={-1} onOpenAutoFocus={(event) => { event.preventDefault(); moreContentRef.current?.focus(); }} side={isMobile ? "bottom" : "right"} align="start" className="w-56 p-1" aria-label="More workspace pages">
            {destinations.map(({ label, to, icon: Icon }) => <div key={to}>
                {to === "/agents/all" || to === "/activity" ? <div role="separator" className="my-1 border-t border-border" /> : null}
                <div className="group/navigation-pin relative flex items-center rounded-sm transition-colors hover:bg-accent">
                  <Link to={to} onClick={() => { setMoreOpen(false); if (isMobile) setSidebarOpen(false); }} className="flex min-w-0 flex-1 items-center gap-2 rounded-sm px-2 py-1.5 pr-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Icon className="size-4 shrink-0 text-muted-foreground" />{label}
                  </Link>
                  {to !== "/apps" && <NavigationPinButton pinKey={to} label={label} pins={pinnedNavigation} className="absolute right-0.5 top-1/2 size-8 -translate-y-1/2 rounded-sm opacity-0 transition-opacity group-hover/navigation-pin:opacity-100 group-focus-within/navigation-pin:opacity-100 pointer-coarse:opacity-100" />}
                </div>
              </div>)}
          </FlyoutContent>
        </Flyout>
      </div>
      {pinnedNavigation.error && <p role="alert" className="px-4 py-2 text-xs text-destructive">{pinnedNavigation.error}</p>}
      {!sidebarCollapsed && session.isSuccess && recents.length > 0 && <div className="design-sidebar-recents"><SidebarSection label="Recents" collapsible={{ open: recentsOpen, onOpenChange: setRecentsOpen }}>
        <RecentNavigationList hasMore={hasMoreRecentTasks} onLoadMore={loadMoreRecentTasks}>
        {recents.map(item => item.kind === "task"
          ? <RecentTaskPinRow key={`${scope}:${item.id}`} task={item.task} pins={pinnedNavigation} />
          : <SidebarProjectTasks key={`${scope}:${item.id}`} project={item.project} userId={userId}
                renderTask={task => <RecentTaskPinRow task={task} pins={pinnedNavigation} />}
                renderRow={toggle => <RecentPinRow pinKey={projectPinKey(item.project)} label={item.project.name} pins={pinnedNavigation}>
                  {toggle}
                </RecentPinRow>} />)}
        </RecentNavigationList>
      </SidebarSection></div>}
      {children}
    </nav>
  </aside></TruncatedTextMarqueeProvider></FlyoutAppearanceProvider>;
}
