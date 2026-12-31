import { uiStyle } from "@/lib/ui-refresh";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AGENT_ROLE_LABELS, type Agent } from "@fructa/shared";
import { AgentAvatar } from "@/components/AgentAvatar";
import { Button } from "@/components/ui/button";
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from "@/components/ui/command";

/** The agent-list props shared with the AgentChatPicker dialog wrapper. */
export interface AgentChatPickerResultsProps {
  agents: Agent[];
  onSelect: (agent: Agent, signal?: AbortSignal) => void | Promise<void>;
  onComplete: () => void;
  loading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  existingChatAgentIds?: readonly string[];
  unreadMessageCounts?: ReadonlyMap<string, number>;
  renderAgentIcon?: (agent: Agent) => ReactNode;
}

/**
 * The cmdk-based agent list inside AgentChatPicker's dialog, isolated in its
 * own module so the command library loads on first picker open instead of
 * riding the startup chunk. The dialog unmounts this content on close.
 */
export function AgentChatPickerResults({ agents, onSelect, onComplete, loading, error, onRetry, existingChatAgentIds, unreadMessageCounts, renderAgentIcon }: AgentChatPickerResultsProps) {
  const existingIds = useMemo(() => new Set(existingChatAgentIds), [existingChatAgentIds]);
  const mounted = useRef(false);
  const selection = useRef<AbortController | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; selection.current?.abort(); };
  }, []);
  const [search, setSearch] = useState("");
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  async function selectAgent(agent: Agent) {
    if (openingId) return;
    setOpeningId(agent.id);
    setSelectionError(null);
    const request = new AbortController();
    selection.current = request;
    try {
      await onSelect(agent, request.signal);
      if (mounted.current) onComplete();
    } catch (error) {
      setSelectionError(error instanceof Error ? error.message : "Couldn’t open chat. Try again.");
    } finally {
      setOpeningId(null);
    }
  }
  return (
    <Command>
      <CommandInput
        aria-label="Search agents by name or role"
        placeholder="Search by name or role…"
        value={search}
        onValueChange={setSearch}
      />
      {selectionError && <p role="alert" className="px-4 py-3 text-sm text-destructive">{selectionError}</p>}
      {openingId && <p role="status" className="sr-only">Opening conversation…</p>}
      {error ? (
        <div role="alert" className="flex flex-col items-start gap-2 p-4 text-sm">
          <p>Couldn’t load agents. Try again.</p>
          {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Retry</Button>}
        </div>
      ) : loading ? (
        <p role="status" className="p-4 text-sm text-muted-foreground">Loading agents…</p>
      ) : (
        <CommandList>
          <CommandEmpty>
            <div className="flex flex-col items-center gap-2 px-4">
              <span>{agents.length ? `No agents match “${search}”` : "No agents yet."}</span>
              {agents.length ? <>
                <span className="text-xs text-muted-foreground">Try another name or role.</span>
                <Button variant="ghost" size="sm" onClick={() => setSearch("")}>Clear search</Button>
              </> : <span className="text-xs text-muted-foreground">Create an agent from the Agents page to start chatting.</span>}
            </div>
          </CommandEmpty>
          <CommandGroup>
            {agents.map((agent) => {
              const unreadCount = unreadMessageCounts?.get(agent.id) ?? 0;
              const roleLabel = AGENT_ROLE_LABELS[agent.role] ?? agent.role;
              const subtitle = agent.title?.trim()
                || (roleLabel.toLocaleLowerCase() !== agent.name.trim().toLocaleLowerCase() ? roleLabel : "");
              return (
                <CommandItem
                  key={agent.id}
                  value={agent.id}
                  keywords={[agent.name, agent.title ?? "", agent.role]}
                  onSelect={() => { void selectAgent(agent); }}
                  disabled={openingId !== null}
                  className="gap-3 px-3 py-3"
                >
                  {renderAgentIcon ? renderAgentIcon(agent) : <AgentAvatar agent={agent} size={32} />}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate font-medium">{agent.name}</span>
                    {subtitle && <span className="truncate text-xs text-muted-foreground">{subtitle}</span>}
                  </span>
                  {unreadCount > 0 && <span role="img" aria-label={`Unread messages from ${agent.name}`} className={uiStyle("size-2 shrink-0 rounded-full bg-primary", "count-unread")} />}
                  {existingChatAgentIds && <span className="shrink-0 text-xs text-muted-foreground">{existingIds.has(agent.id) ? "Open chat" : "New chat"}</span>}
                  {agent.status === "paused" && <span className="text-xs text-(--status-agent-paused)">Paused</span>}
                  {agent.status === "terminated" && <span className="text-xs text-muted-foreground">Terminated</span>}
                  {agent.status === "pending_approval" && <span className="text-xs text-muted-foreground">Awaiting approval</span>}
                </CommandItem>
              );
            })}
          </CommandGroup>
        </CommandList>
      )}
    </Command>
  );
}
