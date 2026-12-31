import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import type { Agent, AgentAppearance } from "@fructa/shared";
import { agentsApi } from "@/api/agents";
import { aiConnectionsQueryOptions } from "@/lib/ai-connections-query";
import { buildNewAgentRuntimeConfig } from "@/lib/new-agent-runtime-config";
import { cn } from "@/lib/utils";
import { AppLogo } from "@/pages/apps/AppLogo";
import {
  buildManagedAiHarnessAdapterConfig,
  listManagedAiHarnesses,
  managedAiHarnessBinding,
  type ManagedAiHarnessOption,
} from "../ai-connections/managed-harness";

export function useManagedAiHarnessChoices({
  companyId,
  open,
  availableBaseHarnesses,
}: {
  companyId: string | null | undefined;
  open: boolean;
  availableBaseHarnesses: readonly string[];
}): ManagedAiHarnessOption[] {
  const aiConnectionsQuery = useQuery(
    aiConnectionsQueryOptions(companyId, { enabled: open }),
  );
  return useMemo(() => {
    const allowed = new Set(availableBaseHarnesses);
    return listManagedAiHarnesses(aiConnectionsQuery.data?.pluginProviders, allowed);
  }, [aiConnectionsQuery.data?.pluginProviders, availableBaseHarnesses]);
}

export function ManagedAiHarnessTiles({
  harnesses,
  selectedChoice,
  disabled,
  onSelect,
}: {
  harnesses: readonly ManagedAiHarnessOption[];
  selectedChoice: string;
  disabled: boolean;
  onSelect: (choiceId: string) => void;
}) {
  return (
    <>
      {harnesses.map((managed) => (
        <label key={managed.choiceId} className="relative cursor-pointer">
          <input
            type="radio"
            disabled={disabled}
            name="new-agent-adapter"
            value={managed.choiceId}
            checked={selectedChoice === managed.choiceId}
            onChange={() => onSelect(managed.choiceId)}
            className="peer sr-only"
          />
          <span
            className={cn(
              "flex min-h-[64px] items-start gap-3 rounded-lg border p-3 text-left transition-[background-color,border-color,box-shadow] duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
              selectedChoice === managed.choiceId
                ? "border-foreground/35 bg-accent shadow-xs"
                : "border-border bg-card hover:border-border/80 hover:bg-accent/40",
              disabled && "opacity-50",
            )}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted/60">
              <AppLogo
                name={managed.label}
                brandKey={managed.slug}
                logoUrl={managed.logoUrl}
                darkLogoUrl={managed.darkLogoUrl}
                size={20}
                compact
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium leading-5">{managed.label}</span>
              <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">
                {managed.providerSummary.description?.trim() || "Managed provider connection"}
              </span>
            </span>
            {selectedChoice === managed.choiceId ? (
              <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
              </span>
            ) : null}
          </span>
        </label>
      ))}
    </>
  );
}

export async function hireManagedAiHarnessAgent({
  companyId,
  draft,
  name,
  appearance,
  managedHarness,
}: {
  companyId: string;
  draft: Agent;
  name: string;
  appearance: AgentAppearance;
  managedHarness: ManagedAiHarnessOption;
}): Promise<Agent> {
  const hired = await agentsApi.hire(companyId, {
    setupAgentId: draft.id,
    name: name.trim() || draft.name,
    appearance,
    role: draft.role,
    ...(draft.reportsTo ? { reportsTo: draft.reportsTo } : {}),
    adapterType: managedHarness.baseHarness,
    adapterConfig: buildManagedAiHarnessAdapterConfig(managedHarness),
    runtimeConfig: {
      ...buildNewAgentRuntimeConfig({ heartbeatEnabled: false }),
      aiConnection: managedAiHarnessBinding(managedHarness),
    },
  });
  return hired.agent;
}
