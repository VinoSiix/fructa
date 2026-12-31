import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, User } from "lucide-react";
import type { Agent } from "@fructa/shared";
import { agentsApi } from "../../api/agents";
import { describeError } from "../../api/errors";
import { AgentAvatar } from "../../components/AgentAvatar";
import { Button } from "../../components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../../components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { useToastActions } from "../../context/ToastContext";
import { queryKeys } from "../../lib/queryKeys";
import { cn } from "../../lib/utils";
import {
  structureManagerCandidates,
  structureRoleLabel,
  type StructureNode,
} from "./model";

interface ReportingLineDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  agent: Agent;
  node: StructureNode | null;
  agents: readonly Agent[];
  onMoved?: (nextManagerId: string | null) => void;
}

/**
 * Pick a new manager for one crew member. The whole branch below them moves
 * with them, so only crew members outside their own reporting line are offered.
 */
export function ReportingLineDialog({
  open,
  onOpenChange,
  companyId,
  agent,
  node,
  agents,
  onMoved,
}: ReportingLineDialogProps) {
  const queryClient = useQueryClient();
  const { pushToast } = useToastActions();
  const currentManagerId = agent.reportsTo ?? null;
  const [search, setSearch] = useState("");
  const [pendingManagerId, setPendingManagerId] = useState<string | null>(currentManagerId);
  const returnFocusRef = useRef<HTMLElement | null>(
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );

  const agentsById = useMemo(
    () => new Map(agents.map((crewMember) => [crewMember.id, crewMember])),
    [agents],
  );
  const candidates = useMemo(
    () => structureManagerCandidates(agents, agent.id, node),
    [agents, agent.id, node],
  );
  const currentManager = currentManagerId ? agentsById.get(currentManagerId) ?? null : null;
  const pendingManager = pendingManagerId ? agentsById.get(pendingManagerId) ?? null : null;
  const changed = pendingManagerId !== currentManagerId;

  const mutation = useMutation({
    mutationFn: (nextManagerId: string | null) =>
      agentsApi.update(agent.id, { reportsTo: nextManagerId }, companyId),
    onSuccess: async (_updated, nextManagerId) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.org(companyId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(agent.id) }),
      ]);
      const nextManagerName = nextManagerId ? agentsById.get(nextManagerId)?.name ?? null : null;
      pushToast({
        title: "Reporting line updated",
        body: nextManagerName
          ? `${agent.name} now reports to ${nextManagerName}.`
          : `${agent.name} is now a top-level crew member.`,
        tone: "success",
      });
      onMoved?.(nextManagerId);
      onOpenChange(false);
    },
  });

  function chooseManager(managerId: string | null) {
    setPendingManagerId(managerId);
    if (mutation.error) mutation.reset();
  }

  const currentSummary = currentManagerId === null
    ? `${agent.name} is currently a top-level crew member.`
    : currentManager
      ? `${agent.name} currently reports to ${currentManager.name}.`
      : `${agent.name}'s current manager is not in this crew.`;
  const errorMessage = mutation.error
    ? describeError(mutation.error, { action: "update the reporting line" }).body
    : null;
  const saveLabel = mutation.isPending
    ? "Saving…"
    : !changed
      ? "Save change"
      : pendingManagerId === null
        ? "Make top-level"
        : pendingManager
          ? `Move to ${pendingManager.name}`
          : "Save change";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!mutation.isPending) onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        className="gap-0 overflow-hidden p-0 sm:max-w-md"
        onCloseAutoFocus={(event) => {
          const target = returnFocusRef.current;
          if (target?.isConnected) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <DialogHeader className="border-b border-border px-4 pt-4 pb-3 pr-10 text-left">
          <DialogTitle className="text-base">Change reporting line</DialogTitle>
          <DialogDescription>
            {currentSummary} Pick a manager outside {agent.name}&apos;s own reporting line —
            their team moves with them.
          </DialogDescription>
        </DialogHeader>

        <Command>
          <CommandInput
            aria-label="Search crew for a manager"
            placeholder="Search crew by name, role or title…"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList className="max-h-80">
            <CommandEmpty>
              <div className="flex flex-col items-center gap-2 px-4">
                <span>No crew match “{search.trim()}”.</span>
                {search ? (
                  <Button variant="ghost" size="sm" onClick={() => setSearch("")}>
                    Clear search
                  </Button>
                ) : null}
              </div>
            </CommandEmpty>
            <CommandGroup heading={`Who should ${agent.name} report to?`}>
              <CommandItem
                value="top-level no manager"
                keywords={["top-level", "no manager", "root"]}
                disabled={mutation.isPending}
                onSelect={() => chooseManager(null)}
                className={cn(
                  "gap-3 px-3 py-2.5",
                  pendingManagerId === null && "bg-accent/50",
                )}
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border bg-background/60 text-muted-foreground">
                  <User className="size-3.5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">No manager</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    Top-level crew member
                  </span>
                </span>
                {currentManagerId === null ? (
                  <span className="shrink-0 text-xs text-muted-foreground">Current</span>
                ) : null}
                {pendingManagerId === null ? (
                  <Check className="size-4 shrink-0 text-primary" aria-hidden />
                ) : null}
              </CommandItem>

              {candidates.map((candidate) => {
                const selected = candidate.id === pendingManagerId;
                const current = candidate.id === currentManagerId;
                const roleLabel = structureRoleLabel(candidate.role);
                return (
                  <CommandItem
                    key={candidate.id}
                    value={`${candidate.name} ${candidate.id}`}
                    keywords={[
                      candidate.name,
                      candidate.role,
                      roleLabel,
                      candidate.title ?? "",
                      candidate.status,
                    ]}
                    disabled={mutation.isPending}
                    onSelect={() => chooseManager(candidate.id)}
                    className={cn("gap-3 px-3 py-2.5", selected && "bg-accent/50")}
                  >
                    <AgentAvatar agent={candidate} size={24} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{candidate.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {roleLabel}
                        {candidate.title ? ` · ${candidate.title}` : ""}
                      </span>
                    </span>
                    {current ? (
                      <span className="shrink-0 text-xs text-muted-foreground">Current</span>
                    ) : null}
                    {selected ? (
                      <Check className="size-4 shrink-0 text-primary" aria-hidden />
                    ) : null}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>

        {errorMessage ? (
          <p role="alert" className="border-t border-border px-4 py-2 text-xs text-destructive">
            {errorMessage}
          </p>
        ) : null}

        <DialogFooter className="border-t border-border px-4 py-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={mutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => mutation.mutate(pendingManagerId)}
            disabled={!changed || mutation.isPending}
          >
            {saveLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
