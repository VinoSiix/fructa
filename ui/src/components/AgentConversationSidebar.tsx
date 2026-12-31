import { ToolbarSearch } from "@/components/ToolbarSearch";
import { uiRefresh, uiStyle } from "@/lib/ui-refresh";
import { useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { ChevronsUpDown, Crown, MoreVertical, PanelLeftOpen, Plus, Search, Settings2, Users, X } from "lucide-react";
import { SortablePinnedList, SortablePinnedRow } from "./PinnedNavigationList";
import { AGENT_ROLE_LABELS, type Agent } from "@fructa/shared";
import { AgentChatPicker } from "@/components/AgentChatPicker";
import { AgentAvatar } from "@/components/AgentAvatar";
import { AgentCharacter } from "@/components/AgentCharacter";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Link, useNavigate } from "@/lib/router";
import { agentRouteRef, cn } from "@/lib/utils";
import { agentDetailHref } from "@/pages/agent-detail-navigation";

export interface AgentConversationSidebarProps {
  agents: Agent[];
  compact?: boolean;
  mobileSwitcher?: boolean;
  /** Agents with a saved conversation; defaults to every listed agent. */
  existingChatAgentIds?: readonly string[];
  availableAgents?: Agent[];
  activeId?: string;
  activeAgent?: Agent;
  primaryAgentId?: string | null;
  previews?: Record<string, string>;
  unreadAgentIds?: readonly string[];
  unreadMessageCounts?: ReadonlyMap<string, number>;
  loading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  initialSearch?: string;
  onSelect?: (agent: Agent, signal?: AbortSignal) => void | Promise<void>;
  onBrowse?: () => void;
  onAddChat?: (agent: Agent, signal?: AbortSignal) => void | Promise<void>;
  historyLoading?: boolean;
  historyError?: Error | null;
  onRetryHistory?: () => void;
  onCreateAgent?: () => void;
  onConfigureAgent?: (agent: Agent) => void;
  renderAgentAction?: (agent: Agent) => ReactNode;
  pinnedAgentIds?: readonly string[];
  pinError?: string | null;
  onReorderPins?: (ids: string[]) => void;
}

const NO_PINNED_AGENTS: readonly string[] = [];
const contactRowClassName = "agent-pin-row agent-contact-pin-row group/agent-pin relative rounded-md";

/** Searchable navigation for one conversation per agent. */
export function AgentConversationSidebar({ agents, compact = false, mobileSwitcher = false, existingChatAgentIds, availableAgents = agents, activeId, activeAgent: providedActiveAgent, primaryAgentId, previews = {}, unreadAgentIds = [], unreadMessageCounts, loading = false, error, onRetry, initialSearch = "", onSelect, onBrowse, onAddChat, historyLoading, historyError, onRetryHistory, onCreateAgent, onConfigureAgent, renderAgentAction, pinnedAgentIds = NO_PINNED_AGENTS, pinError, onReorderPins }: AgentConversationSidebarProps) {
  const navigate = useNavigate();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openMenuAgentId, setOpenMenuAgentId] = useState<string | null>(null);
  const [search, setSearch] = useState(initialSearch);
  const searchRef = useRef<HTMLInputElement>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const rowRectsRef = useRef<Map<string, { top: number; left: number }> | null>(null);
  const headingId = useId();
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) {
      rowRectsRef.current = null;
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const rows = Array.from(nav.querySelectorAll<HTMLElement>("[data-agent-conversation-row]"));
    const nextRects = new Map<string, { top: number; left: number }>();
    for (const row of rows) {
      const id = row.dataset.agentConversationRow;
      if (!id) continue;
      const rect = row.getBoundingClientRect();
      nextRects.set(id, { top: rect.top - navRect.top, left: rect.left - navRect.left });
    }
    const previousRects = rowRectsRef.current;
    const reduceMotion = typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (previousRects && !reduceMotion) {
      for (const row of rows) {
        const id = row.dataset.agentConversationRow;
        if (!id) continue;
        const previous = previousRects.get(id);
        const next = nextRects.get(id);
        if (!previous || !next) continue;
        const dx = previous.left - next.left;
        const dy = previous.top - next.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        for (const animation of row.getAnimations()) {
          if (animation.id === "agent-pin-reorder") animation.cancel();
        }
        row.animate(
          [
            { transform: `translate3d(${dx}px, ${dy}px, 0)` },
            { transform: "translate3d(0, 0, 0)" },
          ],
          {
            id: "agent-pin-reorder",
            duration: 320,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
        );
      }
    }
    rowRectsRef.current = nextRects;
  }, [agents, pinnedAgentIds, search, activeId, loading, error, mobileSwitcher, compact]);

  const unreadIds = useMemo(() => new Set(unreadAgentIds), [unreadAgentIds]);
  const pinnedIds = useMemo(() => new Set(pinnedAgentIds), [pinnedAgentIds]);
  const activeAgent = useMemo(() => {
    if (!mobileSwitcher) return undefined;
    if (providedActiveAgent !== undefined) return providedActiveAgent;
    return activeId ? agents.find((agent) => agent.id === activeId) : undefined;
  }, [activeId, agents, mobileSwitcher, providedActiveAgent]);
  const otherUnreadCount = useMemo(() => {
    if (!mobileSwitcher || !unreadMessageCounts) return 0;
    let total = 0;
    for (const [id, count] of unreadMessageCounts) {
      if (id !== activeId && count > 0) total += count;
    }
    return total;
  }, [activeId, mobileSwitcher, unreadMessageCounts]);
  const pickerTrigger = compact ? (
    <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Browse chats" title="Browse chats">
      <PanelLeftOpen className="size-4" aria-hidden />
    </Button>
  ) : mobileSwitcher ? (
    <Button
      variant="ghost"
      size="sm"
      data-mobile-contextual-nav="agent-chat"
      aria-label="Browse chats"
      className="h-8 w-full max-w-full justify-between gap-2 px-2 text-xs font-medium text-foreground"
    >
      <span className="flex min-w-0 items-center gap-2">
        {activeAgent ? (
          <AgentAvatar agent={activeAgent} size={20} />
        ) : (
          <Users className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span className="truncate">{activeAgent ? activeAgent.name : "Choose an agent"}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
        {otherUnreadCount > 0 ? (
          <span
            role="img"
            aria-label="Unread messages in other chats"
            className={uiStyle("size-2 shrink-0 rounded-full bg-primary", "count-unread")}
          />
        ) : null}
        <ChevronsUpDown className="size-3.5 shrink-0" aria-hidden="true" />
      </span>
    </Button>
  ) : undefined;
  const picker = <AgentChatPicker agents={compact || mobileSwitcher ? agents : availableAgents} open={pickerOpen} onOpenChange={setPickerOpen}
    trigger={pickerTrigger}
    unreadMessageCounts={unreadMessageCounts}
    existingChatAgentIds={existingChatAgentIds ?? agents.map(agent => agent.id)} loading={loading} error={error} onRetry={onRetry}
    renderAgentIcon={agent => <AgentAvatar agent={agent} size={32} />}
    onSelect={async (agent, signal) => {
      if (onAddChat) await onAddChat(agent, signal);
      else if (onSelect) await onSelect(agent, signal);
      else navigate(`/chats/${encodeURIComponent(agentRouteRef(agent))}`);
      if (!signal?.aborted) setSearch("");
    }} />;
  if (compact) return picker;
  if (mobileSwitcher) {
    return (
      <div className="flex flex-col gap-1.5 border-b border-border bg-background px-3 py-1.5">
        {picker}
        {historyError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-2 py-1">
            <p className="text-xs text-muted-foreground">Some chat history couldn’t load.</p>
            {onRetryHistory ? (
              <Button variant="outline" size="sm" onClick={onRetryHistory}>
                Retry chat history
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }
  const query = search.trim().toLocaleLowerCase();
  const matching = agents.filter(agent => `${agent.name} ${agent.title ?? ""} ${agent.role}`.toLocaleLowerCase().includes(query));
  const byId = new Map(matching.map(agent => [agent.id, agent]));
  const pins = pinnedAgentIds.flatMap(id => {
    const agent = byId.get(id);
    return agent ? [agent] : [];
  });
  const ordered = [...pins, ...matching.filter(agent => !pinnedIds.has(agent.id))];
  const visible = primaryAgentId
    ? (() => {
        const primaryIndex = ordered.findIndex(agent => agent.id === primaryAgentId);
        return primaryIndex > 0
          ? [ordered[primaryIndex]!, ...ordered.slice(0, primaryIndex), ...ordered.slice(primaryIndex + 1)]
          : ordered;
      })()
    : ordered;
  const visiblePinnedIds = pins.map(agent => agent.id);
  function focusSearch() {
    setSearch("");
    searchRef.current?.focus();
  }
  return <aside aria-labelledby={headingId} className="flex h-full min-h-0 flex-col border-r border-border bg-background">
    <h2 id={headingId} className="sr-only">Chat contacts</h2>
    <div className="flex shrink-0 items-center gap-2 px-3 pb-3 pt-5">
      {uiRefresh ? (
        <ToolbarSearch inputRef={searchRef} query={search} onQueryChange={setSearch} label="Search chats" placeholder="Search chats" />
      ) : (
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input ref={searchRef} aria-label="Search chats" placeholder="Search chats" value={search} onChange={event => setSearch(event.target.value)}
            onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setSearch(""); } }}
            className="h-9 pl-8 pr-8 text-xs md:text-xs" />
          {search && <Button variant="ghost" size="icon-xs" aria-label="Clear search" className="absolute right-1 top-1/2 -translate-y-1/2" onClick={focusSearch}><X className="size-3" /></Button>}
        </div>
      )}
    </div>
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-3 scrollbar-auto-hide">
      <span role="status" className="sr-only">{loading ? "Loading agents" : `${visible.length} ${visible.length === 1 ? "agent" : "agents"}`}</span>
      {historyLoading && <p role="status" className="px-2 text-xs text-muted-foreground">Loading chat history…</p>}
      {historyError && <div role="alert" className="flex flex-col items-start gap-2 px-2 py-3">
        <p className="text-xs text-muted-foreground">Some chat history couldn’t load.</p>
        <Button variant="outline" size="sm" onClick={onRetryHistory}>Retry chat history</Button>
      </div>}
      {pinError && <p role="alert" className="px-2 text-xs text-destructive">{pinError}</p>}
      {error ? <div role="alert" className="flex flex-col items-start gap-2 px-2 py-6"><p className="text-sm">Couldn’t load your chats.</p><Button variant="outline" size="sm" onClick={onRetry}>Try again</Button></div> : loading ? <div aria-hidden="true" className="flex flex-col gap-1">
        {[0, 1, 2, 3].map(index => <div key={index} className="flex items-center gap-3 rounded-md px-2 py-3 motion-safe:animate-pulse">
          <div className="size-8 shrink-0 rounded-lg bg-muted" />
          <div className="flex flex-1 flex-col gap-2"><div className="h-3 w-2/3 rounded-sm bg-muted" /><div className="h-2 w-full rounded-sm bg-muted" /></div>
        </div>)}
      </div> : visible.length ? <nav ref={navRef} aria-label="Agent conversations" className="flex flex-col gap-1">
        <SortablePinnedList keys={visiblePinnedIds} onReorder={onReorderPins}>
        {visible.map((agent, index) => {
          const selected = activeId === agent.id;
          const unreadCount = unreadMessageCounts?.get(agent.id) ?? 0;
          const canReorder = pinnedIds.has(agent.id) && !!onReorderPins;
          const menuOpen = openMenuAgentId === agent.id;
          const routeRef = encodeURIComponent(agent.status === "terminated" ? agent.id : agentRouteRef(agent));
          const configureHref = agentDetailHref(routeRef, "runtime");
          const roleLabel = AGENT_ROLE_LABELS[agent.role] ?? agent.role;
          const contactSubtitle = agent.title?.trim()
            || (roleLabel.toLocaleLowerCase() !== agent.name.trim().toLocaleLowerCase() ? roleLabel : "");
          const openAgent = (event: ReactMouseEvent<HTMLDivElement>) => {
            event.preventDefault();
            if (onSelect) onSelect(agent);
            else navigate(`/chats/${routeRef}`);
          };
          return <SortablePinnedRow key={agent.id} id={agent.id} label={agent.name} disabled={!canReorder} className={contactRowClassName}
            data-agent-conversation-row={agent.id}
            data-selected={selected || undefined}
            data-menu-open={menuOpen || undefined}
            handleClassName="static right-auto top-auto translate-y-0 size-8 pointer-coarse:size-7 opacity-100 focus-visible:outline-none" handleIconClassName="size-4">
            {() => <>
              <div
                className={cn(
                  "fructa-chat-agent-row agent-contact-row fructa-contact-enter relative flex min-w-0 cursor-pointer items-center gap-3 pointer-coarse:gap-2 rounded-md px-2.5 py-3 text-left",
                  selected
                    ? uiStyle("bg-accent text-accent-foreground", "bg-accent/60 text-foreground")
                    : "group-hover/agent-pin:bg-accent/60 group-focus-within/agent-pin:bg-accent/60 group-data-[menu-open=true]/agent-pin:bg-accent/60",
                )}
                style={{ animationDelay: `${Math.min(index, 12) * 24}ms` }}
                onClick={openAgent}
              >
                <Link to={`/chats/${routeRef}`}
                  aria-label={`Open chat with ${agent.name}`}
                  aria-current={selected ? "page" : undefined}
                  title={`${agent.name}${agent.title ? ` · ${agent.title}` : ""}`}
                  className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {uiRefresh && selected && !agent.appearance?.customAvatarAssetId
                    ? <AgentCharacter agent={agent} size={40} trackingScope="page" followCursor className="pointer-events-none align-middle [&_canvas]:scale-120" />
                    : <AgentAvatar agent={agent} size={40} />}
                </Link>
                <span className="agent-pin-text pointer-events-none relative flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{agent.name}</span>
                    {agent.id === primaryAgentId ? (
                      <span
                        role="img"
                        aria-label="My primary agent"
                        title="My primary agent"
                        className="inline-flex shrink-0 text-foreground"
                      >
                        <Crown aria-hidden="true" className="size-3.5 fill-current" />
                      </span>
                    ) : null}
                  </span>
                  {(agent.status === "terminated" || contactSubtitle) && (
                    <span className="truncate text-xs text-muted-foreground">
                      {agent.status === "terminated" ? "Terminated" : contactSubtitle}
                    </span>
                  )}
                </span>
                {!selected && (unreadCount > 0 || unreadIds.has(agent.id)) && <AgentAvatar agent={agent} size={20} label={`Unread messages from ${agent.name}`} className="shrink-0 transition-opacity group-hover/agent-pin:opacity-0 group-focus-within/agent-pin:opacity-0 group-data-[menu-open=true]/agent-pin:opacity-0 pointer-coarse:pointer-events-none pointer-coarse:absolute pointer-coarse:left-11 pointer-coarse:top-2.5 pointer-coarse:z-10 pointer-coarse:size-5 pointer-coarse:ring-2 pointer-coarse:ring-background" />}
              </div>
              <div className="agent-contact-actions pointer-events-none absolute inset-y-1 right-2 pointer-coarse:right-1 flex items-center rounded-md opacity-0 transition-opacity group-hover/agent-pin:pointer-events-auto group-hover/agent-pin:opacity-100 group-focus-within/agent-pin:pointer-events-auto group-focus-within/agent-pin:opacity-100 group-data-[menu-open=true]/agent-pin:pointer-events-auto group-data-[menu-open=true]/agent-pin:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100">
                <DropdownMenu
                  open={menuOpen}
                  onOpenChange={open => {
                    setOpenMenuAgentId(current => (open ? agent.id : current === agent.id ? null : current));
                  }}
                >
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={`More actions for ${agent.name}`}
                      title={`More actions for ${agent.name}`}
                      onClick={event => event.stopPropagation()}
                      className="flex size-8 pointer-coarse:size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:text-foreground"
                    >
                      <MoreVertical aria-hidden="true" className="size-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="max-w-72">
                    <DropdownMenuItem asChild>
                      <Link
                        to={configureHref}
                        onClick={() => {
                          onConfigureAgent?.(agent);
                        }}
                      >
                        <Settings2 aria-hidden="true" className="size-4" />
                        <span className="truncate">Configure {agent.name}</span>
                      </Link>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                {renderAgentAction?.(agent)}
              </div>
            </>}
          </SortablePinnedRow>;
        })}
        </SortablePinnedList>
      </nav> : !agents.length && (historyLoading || historyError) ? null : <div className="flex flex-col items-start gap-2 px-2 py-6">
        <p className="text-sm font-medium">{agents.length ? "No agents found" : "No chats yet"}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{agents.length ? "Try another name or role." : "Choose an agent to start a conversation."}</p>
        {!agents.length && <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>Choose an agent</Button>}
        {agents.length > 0 && <Button variant="outline" size="sm" onClick={focusSearch}>Clear search</Button>}
      </div>}
      {onCreateAgent && !loading && !error && (
        <button
          type="button"
          onClick={onCreateAgent}
          aria-label="Create a new agent"
          title="Create a new agent"
          className="fructa-create-agent-button fructa-contact-enter my-1 flex size-10 shrink-0 self-center items-center justify-center rounded-full bg-muted/50 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
          style={{ animationDelay: `${Math.min(visible.length, 12) * 24}ms` }}
        >
          <Plus className="size-5" aria-hidden="true" />
        </button>
      )}
    </div>
    {onBrowse && <div className="shrink-0 px-3 py-4">
      <Button variant="ghost" size="sm" className="w-full justify-start gap-2 px-2 text-muted-foreground" onClick={onBrowse}>
        <Users className="size-4" />Browse all agents
      </Button>
    </div>}
    {picker}
  </aside>;
}
