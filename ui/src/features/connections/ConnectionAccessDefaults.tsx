import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Bot, Loader2, UserRound, UsersRound, X } from "lucide-react";
import type {
  ConnectionGrantKind,
  ToolConnectionAuthKind,
  ToolConnectionCreateCapabilities,
} from "@fructa/shared";
import { agentsApi } from "@/api/agents";
import { queryKeys } from "@/lib/queryKeys";
import { useQueryView } from "@/components/QueryView";
import { RadioCardGroup } from "@/components/ui/radio-card";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { AgentMultiSelect, AgentSelect, type AgentMultiSelectOption } from "@/components/AgentMultiSelect";
import { AgentIdentityChipContent, agentIdentityChipClass } from "@/components/agents/AgentIdentityChip";
import { partitionCredentialAgents } from "./credential-access-badges";
import { cn } from "@/lib/utils";

/**
 * Access step (PAP-17835 Surface A).
 *
 * Two binary questions, asked together and *before* any credential is entered,
 * so the reader understands the identity and the reach the secret is about to
 * get. Hick's Law: two choices, not a matrix. Both use full-row radio targets.
 */
export function AccessStep({ companyId, ...props }: Omit<Parameters<typeof AccessStepContent>[0], "agents" | "agentsLoading"> & { companyId: string }) {
  const agentsQuery = useQuery({
    queryKey: queryKeys.agents.list(companyId),
    queryFn: () => agentsApi.list(companyId),
  });
  const agentsView = useQueryView(agentsQuery);
  return <AccessStepContent {...props} agents={(agentsQuery.data ?? []).filter((agent) => agent.status !== "terminated")} agentsLoading={agentsQuery.isLoading || agentsView.kind === "reconnecting"} />;
}

/** Shared Gmail access presentation; callers supply agents so review stories stay offline. */
export function AccessStepContent({
  agents: allAgents,
  agentsLoading = false,
  authKind,
  grantKinds,
  grantKind,
  setGrantKind,
  installChoice,
  setInstallChoice,
  installAgentIds,
  setInstallAgentIds,
  lockedAgentId,
  capabilities,
  githubIdentity = false,
  submitLabel,
  continuesToProvider = false,
  identityLoading = false,
  preserveAgentAccess = false,
  pending = false,
  /** Embedded in the Advanced disclosure: no wizard footer to press. */
  hideFooter = false,
  /** Embedded: drop the page-level width cap so it fits its container. */
  bare = false,
  flat = false,
  onBack,
  onContinue,
}: {
  agents: AgentMultiSelectOption[];
  agentsLoading?: boolean;
  authKind: ToolConnectionAuthKind;
  grantKinds?: ConnectionGrantKind[];
  grantKind: ConnectionGrantKind;
  setGrantKind: (kind: ConnectionGrantKind) => void;
  installChoice: "specific" | "all";
  setInstallChoice: (choice: "specific" | "all") => void;
  installAgentIds: Set<string>;
  setInstallAgentIds: (ids: Set<string>) => void;
  /** Task-hosted intents grant reach only to the agent that requested it. */
  lockedAgentId?: string;
  capabilities?: Pick<ToolConnectionCreateCapabilities, "canCreateOrganizationGrant" | "canSetCompanyInstall"> & {
    organizationGrantReason?: string | null;
    companyInstallReason?: string | null;
    editableAgentIds?: string[];
  } | null;
  githubIdentity?: boolean;
  submitLabel: string;
  /** Only show an external-handoff cue when this action starts provider OAuth. */
  continuesToProvider?: boolean;
  /** Wait for a durable OAuth connection before showing a reconnect identity. */
  identityLoading?: boolean;
  /** Reconnect changes credentials only; existing install reach stays intact. */
  preserveAgentAccess?: boolean;
  pending?: boolean;
  hideFooter?: boolean;
  bare?: boolean;
  flat?: boolean;
  onBack: () => void;
  onContinue: () => void;
}) {
  // "Only agents I choose" / "Just agents I pick" means agents this person may actually edit. When the server
  // has not told us, fall back to every live agent rather than an empty list —
  // an empty picker would read as "you have no agents".
  const editableAgentIds = capabilities?.editableAgentIds;
  const agents = editableAgentIds
    ? allAgents.filter((agent) => editableAgentIds.includes(agent.id))
    : allAgents;
  // Company-wide install is the connection creator's to give. When it is not
  // available the option stays visible and disabled with the reason, so the
  // scope stays legible instead of quietly disappearing.
  const canSetCompanyInstall = capabilities?.canSetCompanyInstall ?? true;
  const canCreateOrganizationGrant = capabilities?.canCreateOrganizationGrant ?? true;
  // A dedicated agent identity is an identity even without a credential.
  const needsIdentityChoice = authKind !== "none" || grantKind === "agent";
  const allowedGrantKinds = grantKinds ?? (["user", "organization"] satisfies ConnectionGrantKind[]);
  const identityChoiceAllowed = !needsIdentityChoice
    || grantKind === "user"
    || grantKind === "agent"
    || canCreateOrganizationGrant;
  const canContinue = identityChoiceAllowed && (preserveAgentAccess
    ? true
    : lockedAgentId
    ? installAgentIds.has(lockedAgentId)
    : grantKind === "agent"
    ? installChoice === "specific" && installAgentIds.size === 1
    : installChoice === "all"
    ? canSetCompanyInstall
    : installAgentIds.size > 0);
  const lockedAgentName = lockedAgentId
    ? allAgents.find((agent) => agent.id === lockedAgentId)?.name ?? "the requesting agent"
    : null;
  const identityHeading = githubIdentity
    ? "Connect GitHub as"
    : allowedGrantKinds.length === 1 && allowedGrantKinds[0] === "agent"
      ? "Who this connection acts as"
      : "Which humans can use this credential?";
  const agentAccessHeading = grantKind === "agent"
    ? githubIdentity ? "Which agent owns this GitHub account?" : "Which agent uses this connection?"
    : githubIdentity && grantKind === "user"
      ? "Which agents may use your GitHub when you’re responsible?"
      : githubIdentity
        ? "Which agents may use the shared GitHub account?"
        : "Which agents can use this connection?";
  const agentAccessLabel = githubIdentity ? agentAccessHeading : "Which agents can use this connection?";

  return (
    <div className={bare ? "" : "mx-auto max-w-2xl"}>
      <div className={flat ? undefined : "overflow-hidden rounded-xl border border-border bg-background"}>
        <div className="divide-y divide-border">
          <section className={flat ? "py-4" : "p-6"}>
            <h2 className="text-sm font-semibold text-foreground">{identityHeading}</h2>
            {githubIdentity && grantKind === "agent" ? (
              <p className="mt-2 text-sm text-muted-foreground">This agent uses this GitHub account for everyone’s work, instead of the person giving instructions.</p>
            ) : null}
            {identityLoading ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Loading connection identity">
                <Skeleton className="h-20 w-full rounded-md" />
                <Skeleton className="h-20 w-full rounded-md" />
              </div>
            ) : needsIdentityChoice && allowedGrantKinds.length === 1 ? (
              <div className="mt-4 flex items-center gap-3 rounded-md border border-border p-4">
                {allowedGrantKinds[0] === "user" ? (
                  <UserRound className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                ) : allowedGrantKinds[0] === "agent" ? (
                  <Bot className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                ) : (
                  <UsersRound className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <div>
                  <div className="text-sm font-medium text-foreground">
                    {allowedGrantKinds[0] === "user"
                      ? githubIdentity ? "My GitHub account" : "Just me"
                      : allowedGrantKinds[0] === "agent"
                        ? "A dedicated account for an agent"
                        : githubIdentity ? "Shared organization GitHub account (advanced)" : "Any human in the organization"}
                  </div>
                  {githubIdentity ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {allowedGrantKinds[0] === "user"
                        ? "Agents use it only for runs where you are the responsible person."
                        : allowedGrantKinds[0] === "agent"
                          ? "That agent always uses this account, regardless of who starts the run."
                          : "Eligible agents use one shared credential, regardless of who starts the run."}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : needsIdentityChoice ? (
              <RadioCardGroup
                ariaLabel={githubIdentity ? identityHeading : "Which humans can use this credential?"}
                className="mt-4 sm:grid-cols-2"
                value={grantKind}
                onValueChange={(next) => {
                  const kind = next as ConnectionGrantKind;
                  setGrantKind(kind);
                  if (kind === "agent") {
                    setInstallChoice("specific");
                    if (installAgentIds.size > 1) setInstallAgentIds(new Set([[...installAgentIds][0]!]));
                  }
                }}
                options={[
                  {
                    value: "user",
                    title: githubIdentity ? "My GitHub account" : "Just me",
                    description: githubIdentity
                      ? "Agents use it only for runs where you are the responsible person."
                      : undefined,
                    icon: <UserRound className="h-4 w-4" aria-hidden="true" />,
                  },
                  {
                    value: "agent",
                    title: "A dedicated account for an agent",
                    description: githubIdentity
                      ? "That agent always uses this account, regardless of who starts the run."
                      : undefined,
                    icon: <Bot className="h-4 w-4" aria-hidden="true" />,
                  },
                  {
                    value: "organization",
                    title: githubIdentity ? "Shared organization GitHub account (advanced)" : "Any human in the organization",
                    description: githubIdentity
                      ? "Eligible agents use one shared credential, regardless of who starts the run."
                      : undefined,
                    icon: <UsersRound className="h-4 w-4" aria-hidden="true" />,
                    accessibleLabel: canCreateOrganizationGrant
                      ? githubIdentity ? "Shared organization GitHub account (advanced)" : "Any human in the organization"
                      : `${githubIdentity ? "Shared organization GitHub account (advanced)" : "Any human in the organization"}. Unavailable: ${capabilities?.organizationGrantReason ??
                        "Only a connection manager can share this credential with the organization."}`,
                    tooltip: canCreateOrganizationGrant
                      ? undefined
                      : capabilities?.organizationGrantReason ??
                        "Only a connection manager can share this credential with the organization.",
                    disabled: !canCreateOrganizationGrant,
                  },
                ].filter((option) => allowedGrantKinds.includes(option.value as ConnectionGrantKind))}
              />
            ) : (
              // A connection with no credential has no identity to choose, so
              // asking would be a meaningless decision.
              <p className="mt-4 text-sm text-muted-foreground">No identity required</p>
            )}
          </section>

          <section className={flat ? "py-4" : "p-6"}>
            <h2 className="text-sm font-semibold text-foreground">{agentAccessHeading}</h2>
            {preserveAgentAccess ? (
              <div className="mt-4 flex items-start gap-3 rounded-md border border-border bg-muted/40 p-4">
                <UsersRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <div className="text-sm font-medium text-foreground">Existing agent access stays the same</div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Reconnecting replaces the credential without changing which agents can use it.
                  </p>
                </div>
              </div>
            ) : lockedAgentId ? (
              <p className="mt-2 text-sm text-muted-foreground">
                This task grants access only to <span className="font-medium text-foreground">{lockedAgentName}</span>.
                Existing connection access is left unchanged.
              </p>
            ) : (
              grantKind === "agent" ? (
                <p className="mt-2 text-sm text-muted-foreground">Choose exactly one agent. This identity cannot be shared with other agents.</p>
              ) : <RadioCardGroup
                ariaLabel={agentAccessLabel}
                className="mt-4 sm:grid-cols-2"
                value={installChoice}
                onValueChange={(next) => setInstallChoice(next as "specific" | "all")}
                options={[
                  {
                    value: "specific",
                    title: githubIdentity ? "Only agents I choose" : "Just agents I pick",
                    description: githubIdentity
                      ? grantKind === "user"
                        ? "Only selected agents may use your GitHub when you’re responsible."
                        : "Only selected agents may use the shared account."
                      : undefined,
                    icon: <Bot className="h-4 w-4" aria-hidden="true" />,
                  },
                  {
                    value: "all",
                    title: "Any agent",
                    description: githubIdentity
                      ? grantKind === "user"
                        ? "Every agent may use your GitHub when you’re responsible."
                        : "Every agent may use the shared account."
                      : undefined,
                    icon: <BotGroupIcon />,
                    accessibleLabel: canSetCompanyInstall
                      ? "Any agent"
                      : `Any agent. Unavailable: ${capabilities?.companyInstallReason ??
                        "Only someone who can configure this connection can choose this."}`,
                    tooltip: canSetCompanyInstall
                      ? undefined
                      : capabilities?.companyInstallReason ??
                        "Only someone who can configure this connection can choose this.",
                    disabled: !canSetCompanyInstall,
                  },
                ]}
              />
            )}
            {!preserveAgentAccess && !lockedAgentId && (installChoice === "specific" || grantKind === "agent") ? (
              <div className="mt-3">
                <AgentMultiSelect
                  agents={agents}
                  selectedAgentIds={installAgentIds}
                  onChange={(next) => setInstallAgentIds(
                    grantKind === "agent" && next.size > 1 ? new Set([[...next].at(-1)!]) : next,
                  )}
                  loading={agentsLoading}
                  emptyMessage="You cannot edit any agents yet."
                  showSelectionPreview={false}
                />
              </div>
            ) : null}
          </section>
        </div>
      </div>

      {/* Mobile stacks actions full-width with the primary action first in
          reading order; desktop keeps Back on the left. */}
      {hideFooter ? null : <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" className="w-full sm:w-auto" onClick={onBack} disabled={pending}>
          Back
        </Button>
        <Button
          className="w-full sm:w-auto"
          onClick={onContinue}
          disabled={!canContinue || identityLoading || pending}
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {submitLabel}
          {!pending && continuesToProvider ? <ArrowUpRight className="h-4 w-4" aria-hidden="true" /> : null}
        </Button>
      </div>}
    </div>
  );
}

/**
 * The stated default (PAP-659 C0).
 *
 * The Access step used to ask two questions whose answers were already correct
 * on arrival. Instead of asking, the resolved answer is printed in one line
 * above the primary action and repeated on the completion screen, so the reach
 * being granted is said twice on the happy path without costing a click.
 */
export function connectionDefaultSummarySentence(input: {
  grantKind: ConnectionGrantKind;
  authKind: ToolConnectionAuthKind;
  installChoice: "specific" | "all";
  installCount: number;
  lockedAgentId?: string | null;
  preserveAgentAccess?: boolean;
}): string {
  const identity = input.authKind === "none"
    ? "No sign-in needed"
    : input.grantKind === "user"
      ? "Connects as you"
      : input.grantKind === "agent"
        ? "Connects as a dedicated agent account"
        : "Connects for everyone in your organization";
  const reach = input.preserveAgentAccess
    ? "agent access stays as it is"
    : input.lockedAgentId
      ? "available to the agent that asked for it"
      : input.grantKind === "agent"
        ? input.installCount === 1 ? "available only to the chosen agent" : "choose the one agent that uses it"
      : input.installChoice === "all"
        ? "available to all agents"
        : input.installCount === 0
          ? "no agents selected yet"
          : `available to ${input.installCount} selected ${input.installCount === 1 ? "agent" : "agents"}`;
  return `${identity}, ${reach}.`;
}

/**
 * The stated default plus the collapsed Change disclosure that replaced the
 * Access step. It sits in the same place on every connector and never blocks
 * the primary action: opening it is optional, and everything inside it can
 * also be changed on the Permissions tab after connecting.
 */
export function ConnectionAccessDefaults({
  companyId,
  agents,
  sentence,
  notice,
  extra,
  flat = false,
  forceOpen = false,
  disabled = false,
  ...accessProps
}: Omit<Parameters<typeof AccessStepContent>[0], "agents" | "agentsLoading" | "submitLabel" | "onBack" | "onContinue" | "pending" | "continuesToProvider" | "hideFooter" | "bare"> & {
  companyId: string;
  /**
   * Supplied by callers that already hold the agent list — design specimens and
   * review stories, which must not reach the network. Omitted in the product,
   * where the disclosure fetches its own.
   */
  agents?: AgentMultiSelectOption[];
  sentence: string;
  /** Shown when the resolved default genuinely cannot apply. Never a step. */
  notice?: string[];
  /**
   * Connector-specific advanced settings — alternate methods, access level,
   * provider config, a customer-owned OAuth client. They share this one
   * disclosure rather than opening a second one on the same screen.
   */
  extra?: ReactNode;
  /** Something inside is load-bearing right now, so do not hide it. */
  forceOpen?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const expanded = open || forceOpen;
  const { installChoice, installAgentIds } = accessProps;
  const { selected, available } = useMemo(
    () => partitionCredentialAgents(flat && installChoice === "specific" ? agents ?? [] : [], installAgentIds),
    [flat, agents, installAgentIds, installChoice],
  );
  const editable = !disabled && !accessProps.lockedAgentId && !accessProps.preserveAgentAccess && accessProps.grantKind !== "agent";
  const ownerLabel = accessProps.grantKind === "organization" ? "Organization" : "You";

  return (
    <Collapsible open={expanded} onOpenChange={setOpen} className={flat ? "w-full" : "mt-6 rounded-lg border border-border bg-muted/30 px-4 py-3"}>
      <div className={cn("flex justify-between gap-x-3 gap-y-1", flat ? "items-baseline" : "flex-wrap items-baseline")}>
        <p className={cn("min-w-0 text-muted-foreground", flat ? "text-xs" : "text-sm")}>{sentence}</p>
        <CollapsibleTrigger asChild><Button
          type="button"
          variant="link"
          className="ml-auto h-auto shrink-0 p-0 text-xs font-semibold underline underline-offset-2"
          disabled={disabled}
        >
          {expanded && !forceOpen ? "Done" : "Change"}
        </Button></CollapsibleTrigger>
      </div>
      {flat && <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Credential access">
        <span className={cn(agentIdentityChipClass, "h-7")}>
          {accessProps.grantKind === "organization" ? <UsersRound className="size-4" /> : <UserRound className="size-4" />}
          {ownerLabel}
        </span>
        {installChoice === "all" && <span className={cn(agentIdentityChipClass, "h-7")}><Bot className="size-4" />Any agent</span>}
        {selected.map(agent => <span key={agent.id} className={cn(agentIdentityChipClass, "h-7")}>
          <AgentIdentityChipContent agent={agent} />
          {editable && <button type="button" aria-label={`Remove ${agent.name}`} className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:text-foreground" onClick={() => {
            const next = new Set(installAgentIds);
            next.delete(agent.id);
            accessProps.setInstallAgentIds(next);
          }}><X className="size-3" /></button>}
        </span>)}
        {editable && installChoice === "specific" && <AgentSelect addChip agents={available} value="" disabled={!available.length}
          triggerClassName="size-7 justify-center rounded-md border-dashed bg-transparent p-0 text-muted-foreground"
          onChange={id => accessProps.setInstallAgentIds(new Set(installAgentIds).add(id))} />}
      </div>}
      {(notice ?? []).map((reason) => (
        <p key={reason} className="mt-2 text-xs text-muted-foreground">{reason}</p>
      ))}
      <CollapsibleContent>
        <div className="mt-3 space-y-6">
          {extra}
          {agents
            ? <AccessStepContent flat={flat} {...accessProps} agents={agents} bare hideFooter submitLabel="" onBack={() => {}} onContinue={() => {}} />
            : <AccessStep flat={flat} {...accessProps} companyId={companyId} bare hideFooter submitLabel="" onBack={() => {}} onContinue={() => {}} />}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function BotGroupIcon() {
  return (
    <span className="relative block h-4 w-5" aria-hidden="true">
      <Bot className="absolute left-0 top-0 h-3.5 w-3.5" />
      <Bot className="absolute bottom-0 right-0 h-3.5 w-3.5" />
    </span>
  );
}
