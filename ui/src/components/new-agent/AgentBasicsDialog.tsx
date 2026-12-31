import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronRight, UserPlus } from "lucide-react";
import { FRUCTA_RUNNER_ACPX_PROFILES } from "@fructa/adapter-utils";
import { DEFAULT_CODEX_LOCAL_MODEL } from "@fructa/adapter-codex-local";
import {
  ANTIGRAVITY_API_KEY_DEFAULT_MODEL,
  environmentLoginRequiresAgent,
  environmentSupportsLoginPty,
  preferredLoginEnvironmentId,
  type Agent,
  type AiConnectionBinding,
} from "@fructa/shared";
import { getUIAdapter } from "@/adapters";
import { getAdapterDisplay } from "@/adapters/adapter-display-registry";
import { adaptersApi } from "@/api/adapters";
import { agentsApi } from "@/api/agents";
import { environmentsApi } from "@/api/environments";
import { instanceSettingsApi } from "@/api/instanceSettings";
import { useCompany } from "@/context/CompanyContext";
import { useAgentAppearanceDraft } from "@/hooks/useAgentAppearanceDraft";
import { useCloudHarnessPolicy } from "@/hooks/useCloudHarnessPolicy";
import { useCloudInstance } from "@/hooks/useCloudInstance";
import {
  resolveAdapterTestEnvironmentId,
  resolveLocalDefaultEnvironmentId,
  resolveManagedSandboxEnvironmentId,
} from "@/lib/adapter-test-environment";
import { agentComputerHostsLogin, useAgentComputerLogin } from "@/lib/agent-computer-login";
import { companyEnvironmentsQuery } from "@/lib/company-environments-query";
import { resolveForcedKubernetesEnvironment } from "@/lib/forced-kubernetes-environment";
import { isNewAgentAdapterAllowed } from "@/lib/new-agent-adapters";
import { buildNewAgentRuntimeConfig } from "@/lib/new-agent-runtime-config";
import { queryKeys } from "@/lib/queryKeys";
import { createUuid } from "@/lib/uuid";
import { cn } from "@/lib/utils";
import { CONNECT_SOURCE_NAMES } from "../AdapterLoginChrome";
import { AdapterMark } from "../AdapterMark";
import { AgentCharacter } from "../AgentCharacter";
import { defaultCreateValues } from "../agent-config-defaults";
import { AiConnectionField } from "../ai-connections/AiConnectionField";
import {
  hireManagedAiHarnessAgent,
  ManagedAiHarnessTiles,
  useManagedAiHarnessChoices,
} from "./ManagedAiHarnessTiles";
import {
  isCoreProviderAdapter,
  isSameHarnessSetupDraft,
  mergeResumedDraftAdapterConfig,
  mergeResumedDraftRuntimeConfig,
  resolveWireAdapterSelection,
} from "./agent-basics-config";
import {
  ProviderAuthStep,
  type ProviderAuthAdapterType,
  type ProviderConnection,
} from "../provider-auth/ProviderAuthStep";
import { QueryErrorState, useQueryView } from "../QueryView";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";

export type AgentBasics = {
  name: string;
  adapterType: string;
  runnerProvider: string;
  runner: string;
  setupAgentId: string;
};
export { AdapterMark } from "../AdapterMark";
export { isCoreProviderAdapter } from "./agent-basics-config";

export type AgentBasicsStep = "name" | "adapter" | "connect";

function AgentBasicsCharacter({ compact = false }: { compact?: boolean }) {
  const { selectedCompanyId } = useCompany();
  const { appearance } = useAgentAppearanceDraft(`${selectedCompanyId}:new-agent`);
  return (
    <AgentCharacter
      appearance={appearance}
      state="idle"
      size={compact ? 96 : 128}
      className={compact ? "size-14" : "size-36"}
      trackingScope="page"
    />
  );
}

export function AgentBasicsDialog({
  open,
  onClose,
  onContinue,
  onComplete,
  initialAdapter = "",
  initialName = "",
  setupAgentId,
  initialStep,
  onInvite,
}: {
  open: boolean;
  onClose: () => void;
  onContinue?: (basics: AgentBasics) => void;
  onComplete?: (agent: Agent) => void;
  initialAdapter?: string;
  initialName?: string;
  setupAgentId?: string;
  initialStep?: AgentBasicsStep;
  onInvite?: () => void;
}) {
  const id = useId();
  const { selectedCompanyId: companyId } = useCompany();
  const cache = useQueryClient();
  const appearanceDraft = useAgentAppearanceDraft(`${companyId}:new-agent`);
  const setupId = useRef(setupAgentId ?? createUuid());
  if (setupAgentId) setupId.current = setupAgentId;
  const saved = useRef<Agent | null>(null);
  const busy = useRef(false);
  const hiringRef = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [saving, setSaving] = useState(false);
  const [hiring, setHiring] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [advancedBinding, setAdvancedBinding] = useState<AiConnectionBinding | undefined>();
  const [retryingLoginComputer, setRetryingLoginComputer] = useState(false);

  const cloud = Boolean(useCloudInstance());
  const harnessPolicy = useCloudHarnessPolicy();
  const experimental = useQuery({
    queryKey: queryKeys.instance.experimentalSettings,
    queryFn: instanceSettingsApi.getExperimental,
    enabled: open,
  });
  const [name, setName] = useState(initialName);
  const [adapterType, setAdapterType] = useState(initialAdapter);
  const [step, setStep] = useState<AgentBasicsStep>(
    initialStep ?? (setupAgentId ? (isCoreProviderAdapter(initialAdapter) ? "connect" : "adapter") : "name"),
  );

  const adaptersQuery = useQuery({
    queryKey: queryKeys.adapters.availability(companyId ?? "none", null),
    queryFn: () => adaptersApi.list({ companyId: companyId! }),
    enabled: open && Boolean(companyId),
  });
  const adaptersView = useQueryView(adaptersQuery);
  const adapters = adaptersView.data;
  const nativeRunner = adapters?.find(
    (adapter) =>
      adapter.type === "fructa_runner" &&
      adapter.loaded &&
      !adapter.disabled &&
      adapter.supportedRunners?.length !== 0,
  );
  const wrapperSupports = (harness: string) =>
    Boolean(nativeRunner) &&
    (!nativeRunner?.supportedAdapters || nativeRunner.supportedAdapters.includes(harness));
  const copilotAvailable =
    (!cloud || harnessPolicy.isCloudRunnerProviderAllowed("copilot")) &&
    wrapperSupports("copilot_runtime") &&
    FRUCTA_RUNNER_ACPX_PROFILES.some((profile) => profile.value === "copilot" && profile.qualified);
  const kimiAvailable =
    (!cloud || harnessPolicy.isCloudRunnerProviderAllowed("kimi")) &&
    wrapperSupports("kimi_local") &&
    experimental.data?.enableNativeRunner === true &&
    FRUCTA_RUNNER_ACPX_PROFILES.some((profile) => profile.value === "kimi" && profile.qualified);
  const antigravityQualified = FRUCTA_RUNNER_ACPX_PROFILES.some(
    (profile) => profile.value === "antigravity" && profile.qualified,
  );
  const antigravityCandidate = nativeRunner?.candidateHarnesses?.find(
    (candidate) => candidate.agent === "antigravity",
  );
  const antigravityAvailable =
    (!cloud || harnessPolicy.isCloudRunnerProviderAllowed("antigravity")) &&
    wrapperSupports("antigravity_runtime");
  const choices = useMemo(
    () => [
      ...(adapters ?? []).filter(
        (adapter) =>
          adapter.loaded &&
          !adapter.disabled &&
          adapter.supportedRunners?.length !== 0 &&
          adapter.type !== "fructa_runner" &&
          isNewAgentAdapterAllowed(adapter.type, {
            cloud,
            harnessPolicy,
            nativeRunnerEnabled: experimental.data?.enableNativeRunner === true,
          }) &&
          (!cloud || adapter.type !== "cursor_cloud" || adapter.supportedRunners?.includes("fructa")) &&
          !["process", "http"].includes(adapter.type) &&
          !getAdapterDisplay(adapter.type).comingSoon,
      ),
      ...(copilotAvailable ? [{ ...nativeRunner!, type: "copilot_runtime" }] : []),
      ...(antigravityAvailable ? [{ ...nativeRunner!, type: "antigravity_runtime" }] : []),
      ...(kimiAvailable ? [{ ...nativeRunner!, type: "kimi_runtime" }] : []),
    ],
    [adapters, antigravityAvailable, cloud, copilotAvailable, experimental.data?.enableNativeRunner, harnessPolicy, kimiAvailable, nativeRunner],
  );
  const baseChoiceTypes = useMemo(() => choices.map((adapter) => adapter.type), [choices]);
  const managedHarnesses = useManagedAiHarnessChoices({
    companyId,
    open,
    availableBaseHarnesses: baseChoiceTypes,
  });
  const selectedManagedHarness = useMemo(
    () => managedHarnesses.find((item) => item.choiceId === adapterType) ?? null,
    [adapterType, managedHarnesses],
  );
  const validAdapter = Boolean(selectedManagedHarness) || choices.some((adapter) => adapter.type === adapterType);
  const availableCoreAdapterTypes = useMemo(
    () => new Set(choices.map((c) => c.type).filter(isCoreProviderAdapter)),
    [choices],
  );
  const connectionAdapter: ProviderAuthAdapterType | null = isCoreProviderAdapter(adapterType)
    ? adapterType
    : null;
  const connectStepActive = open && step === "connect" && Boolean(companyId) && Boolean(connectionAdapter);

  // Step 3 (Connect) queries — only active when connecting a core provider.
  const envs = useQuery(
    companyEnvironmentsQuery(companyId, {
      enabled: connectStepActive,
      refetchOnWindowFocus: true,
    }),
  );
  const caps = useQuery({
    queryKey: queryKeys.environments.capabilities(companyId ?? "none"),
    queryFn: () => environmentsApi.capabilities(companyId!),
    enabled: connectStepActive,
  });
  const settings = useQuery({
    queryKey: queryKeys.instance.settings,
    queryFn: instanceSettingsApi.get,
    enabled: connectStepActive,
  });
  const general = useQuery({
    queryKey: queryKeys.instance.generalSettings,
    queryFn: instanceSettingsApi.getGeneral,
    enabled: connectStepActive,
  });

  const activeDraftId = saved.current?.id ?? setupAgentId ?? null;
  const draftAgentQuery = useQuery({
    queryKey: queryKeys.agents.detail(activeDraftId ?? "new"),
    queryFn: () => agentsApi.get(activeDraftId!, companyId!),
    enabled: connectStepActive && Boolean(activeDraftId),
    refetchInterval: (query) => {
      const agent = query.state.data;
      if (!agent || agent.lifecycleError) return false;
      return agent.pauseReason === "setup" &&
        ["preparing", "pausing"].includes(agent.lifecycleState ?? "")
        ? 500
        : false;
    },
  });
  const activeAgent =
    (draftAgentQuery.data?.companyId === companyId ? draftAgentQuery.data : null) ?? saved.current;
  useEffect(() => {
    if (activeAgent) saved.current = activeAgent;
  }, [activeAgent]);

  const managedOnly = experimental.data?.enableManagedSandboxOnly === true;
  const forced = resolveForcedKubernetesEnvironment(
    general.data?.executionMode,
    envs.data ?? [],
  );
  const forcedEnvironmentId = forced.kubernetesEnvironment?.id ?? null;
  const { environmentId, environmentError } = useMemo(() => {
    if (!connectStepActive) return { environmentId: null, environmentError: null };
    if (forced.forced) {
      return {
        environmentId: forcedEnvironmentId,
        environmentError: forcedEnvironmentId
          ? null
          : "No Kubernetes execution environment is available.",
      };
    }
    try {
      return {
        environmentId: resolveAdapterTestEnvironmentId({
          agentDefaultEnvironmentId: activeAgent?.defaultEnvironmentId ?? null,
          instanceDefaultEnvironmentId: settings.data?.defaultEnvironmentId ?? null,
          localDefaultEnvironmentId: resolveLocalDefaultEnvironmentId(envs.data ?? []),
          managedSandboxOnly: managedOnly,
          managedSandboxEnvironmentId: resolveManagedSandboxEnvironmentId(envs.data ?? []),
          visibleEnvironmentIds: (envs.data ?? []).map((env) => env.id),
        }),
        environmentError: null,
      };
    } catch (cause) {
      return {
        environmentId: null,
        environmentError:
          cause instanceof Error ? cause.message : "Could not resolve the execution environment.",
      };
    }
  }, [
    activeAgent?.defaultEnvironmentId,
    connectStepActive,
    envs.data,
    forcedEnvironmentId,
    forced.forced,
    managedOnly,
    settings.data?.defaultEnvironmentId,
  ]);

  const envAdaptersQuery = useQuery({
    queryKey: queryKeys.adapters.availability(companyId ?? "none", environmentId),
    queryFn: () => adaptersApi.list({ companyId: companyId!, environmentId }),
    enabled: connectStepActive && Boolean(companyId),
  });
  const envNativeRunner = (envAdaptersQuery.data ?? adapters)?.find(
    (adapter) => adapter.type === "fructa_runner" && adapter.loaded && !adapter.disabled,
  );
  const resolvedAntigravityCandidate =
    envNativeRunner?.candidateHarnesses?.find((candidate) => candidate.agent === "antigravity") ??
    antigravityCandidate;
  const defaultRunner = (envAdaptersQuery.data ?? adapters)?.find(
    (adapter) => adapter.type === adapterType,
  )?.defaultRunner;

  const environment = envs.data?.find((env) => env.id === environmentId) ?? null;
  const preparingComputer =
    activeAgent?.pauseReason === "setup" &&
    ["preparing", "pausing"].includes(activeAgent.lifecycleState ?? "");
  const ownLoginComputerReady = Boolean(
    activeAgent &&
      agentComputerHostsLogin(
        activeAgent,
        environmentId,
        settings.data?.defaultEnvironmentId ?? null,
      ),
  );
  const loginHostId = connectionAdapter
    ? preferredLoginEnvironmentId(
        environment,
        connectionAdapter,
        caps.data?.pluginLoginTargets,
        { ownEnvironmentId: ownLoginComputerReady ? environmentId : null },
      )
    : null;
  const loginHost = envs.data?.find((env) => env.id === loginHostId) ?? null;
  const loginOnComputer = environmentLoginRequiresAgent(loginHost, caps.data);
  const canLogin = connectionAdapter
    ? environmentSupportsLoginPty(loginHost, caps.data, connectionAdapter)
    : false;
  const loginComputer = useAgentComputerLogin({
    required: connectStepActive && loginOnComputer && loginHostId === environmentId,
    agent: activeAgent,
    environmentId: loginHostId,
    instanceDefaultEnvironmentId: settings.data?.defaultEnvironmentId ?? null,
    settled: true,
    holdKey: connectionAdapter ?? adapterType,
  });
  const loginComputerReadFailed =
    loginOnComputer && !loginComputer.ready && draftAgentQuery.isError;
  const loginComputerError =
    !loginOnComputer || loginComputer.ready
      ? null
      : loginComputerReadFailed
        ? "Could not check your agent's computer."
        : activeAgent?.lifecycleError ?? null;

  const connectHostReady = Boolean(
    !environmentError &&
      !envs.isPending &&
      !settings.isPending &&
      !experimental.isPending &&
      !general.isPending &&
      !caps.isPending &&
      activeAgent?.lifecycleState !== "pausing",
  );

  async function retryLoginComputer() {
    if (!companyId || retryingLoginComputer) return;
    setRetryingLoginComputer(true);
    try {
      if (loginComputerReadFailed || !activeAgent) {
        await draftAgentQuery.refetch();
        return;
      }
      const updated = await agentsApi.retryLifecycle(activeAgent.id, companyId);
      saved.current = updated;
      cache.setQueryData(queryKeys.agents.detail(updated.id), updated);
      setSaveError(null);
    } catch (cause) {
      setSaveError(
        cause instanceof Error
          ? cause.message
          : "Could not retry preparing your agent's computer.",
      );
    } finally {
      setRetryingLoginComputer(false);
    }
  }

  async function persistAdapterSelection(targetAdapter: string): Promise<Agent> {
    if (!companyId) throw new Error("Select an organization to create an agent.");
    let agent = saved.current;
    if (!agent && setupAgentId) agent = await agentsApi.get(setupId.current, companyId);
    if (!agent) throw new Error("Agent draft could not be found.");

    const { nextAdapter, nextProvider, nextRunner, adapterConfig } = resolveWireAdapterSelection(
      targetAdapter,
      cloud,
    );
    const pendingAntigravity = nextProvider === "antigravity" && !antigravityQualified;
    const { setupAdapterChoice: _previousChoice, ...metadata } = agent.metadata ?? {};
    agent = await agentsApi.update(
      agent.id,
      {
        name: name.trim(),
        ...(pendingAntigravity
          ? {
              metadata: {
                ...metadata,
                setupAdapterPending: true,
                setupAdapterChoice: {
                  adapterType: nextAdapter,
                  runnerProvider: nextProvider,
                  runner: "auto",
                },
              },
            }
          : {
              adapterType: nextAdapter,
              runner: nextRunner,
              adapterConfig,
              metadata: { ...metadata, setupAdapterPending: false },
            }),
      },
      companyId,
    );
    saved.current = agent;
    cache.setQueryData(queryKeys.agents.detail(agent.id), agent);
    void cache.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
    return agent;
  }

  async function switchConnectProvider(target: ProviderAuthAdapterType) {
    setAdapterType(target);
    setAdvancedBinding(undefined);
    setSaveError(null);
    try {
      await persistAdapterSelection(target);
    } catch (cause) {
      if (active.current) {
        setSaveError(cause instanceof Error ? cause.message : "Could not switch provider.");
      }
    }
  }

  async function submit() {
    if (busy.current || !name.trim() || (step === "adapter" && !validAdapter)) return;
    busy.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      if (!companyId) throw new Error("Select an organization to create an agent.");
      let agent = saved.current;
      if (!agent && setupAgentId) agent = await agentsApi.get(setupId.current, companyId);
      const creatingRecord = !agent;
      if (!agent) {
        const existing = (await agentsApi.list(companyId)).filter(
          (item) => item.id !== setupId.current,
        );
        const leader = existing.find((item) => item.role === "ceo" && item.status !== "terminated");
        const provisionalAdapter = adapters?.some(
          (item) => item.type === "process" && item.disabled,
        )
          ? choices[0]?.type
          : "process";
        if (!provisionalAdapter) throw new Error("No agent adapters are available on this instance.");
        // This adapter is provisional; the setup hold prevents execution.
        agent = await agentsApi.create(companyId, {
          setupId: setupId.current,
          name: name.trim(),
          appearance: appearanceDraft.appearance,
          role: existing.length ? "general" : "ceo",
          ...(leader ? { reportsTo: leader.id } : {}),
          adapterType: ["copilot_runtime", "antigravity_runtime", "kimi_runtime"].includes(
            provisionalAdapter,
          )
            ? "fructa_runner"
            : provisionalAdapter,
          ...(["copilot_runtime", "antigravity_runtime", "kimi_runtime"].includes(
            provisionalAdapter,
          )
            ? {
                adapterConfig: {
                  provider: "acpx",
                  acpxAgent:
                    provisionalAdapter === "copilot_runtime"
                      ? "copilot"
                      : provisionalAdapter === "kimi_runtime"
                        ? "kimi"
                        : "antigravity",
                },
              }
            : {}),
          metadata: { setupAdapterPending: true },
          runtimeConfig: buildNewAgentRuntimeConfig({ heartbeatEnabled: false }),
        });
        if (active.current) setName(agent.name);
      }
      saved.current = agent;

      if (step === "name") {
        if (!creatingRecord && agent.name !== name.trim()) {
          agent = await agentsApi.update(agent.id, { name: name.trim() }, companyId);
          saved.current = agent;
        }
        cache.setQueryData(queryKeys.agents.detail(agent.id), agent);
        void cache.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
        if (active.current) setStep("adapter");
        return;
      }

      if (selectedManagedHarness) {
        const hiredAgent = await hireManagedAiHarnessAgent({
          companyId,
          draft: agent,
          name,
          appearance: appearanceDraft.appearance,
          managedHarness: selectedManagedHarness,
        });
        saved.current = hiredAgent;
        cache.setQueryData(queryKeys.agents.detail(hiredAgent.id), hiredAgent);
        void cache.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
        void cache.invalidateQueries({ queryKey: queryKeys.approvals.list(companyId) });
        appearanceDraft.clear();
        if (!active.current) return;
        if (onComplete) onComplete(hiredAgent);
        else if (onContinue) {
          onContinue({
            name: hiredAgent.name,
            adapterType: selectedManagedHarness.baseHarness,
            runnerProvider: "codex",
            runner: "auto",
            setupAgentId: hiredAgent.id,
          });
        }
        return;
      }

      agent = await persistAdapterSelection(adapterType);
      if (!active.current) return;

      if (isCoreProviderAdapter(adapterType)) {
        setAdvancedBinding(undefined);
        setStep("connect");
        return;
      }

      // Non-core harness: drop straight into /agents/:id/runtime as a setup draft.
      appearanceDraft.clear();
      if (onComplete) {
        onComplete(agent);
      } else if (onContinue) {
        const { nextAdapter, nextProvider, nextRunner } = resolveWireAdapterSelection(
          adapterType,
          cloud,
        );
        onContinue({
          name: agent.name,
          adapterType: nextAdapter,
          runnerProvider: nextProvider,
          runner: nextRunner,
          setupAgentId: agent.id,
        });
      }
    } catch (cause) {
      if (active.current) {
        setSaveError(cause instanceof Error ? cause.message : "Could not save agent setup.");
      }
    } finally {
      busy.current = false;
      if (active.current) setSaving(false);
    }
  }

  async function hireAndComplete(connection: ProviderConnection) {
    if (!companyId || !connectionAdapter || hiringRef.current) return;
    hiringRef.current = true;
    setHiring(true);
    setSaveError(null);
    try {
      const created =
        activeAgent ??
        (activeDraftId ? await agentsApi.get(activeDraftId, companyId) : null);
      if (!created) throw new Error("Agent draft could not be found.");

      const sameHarness = isSameHarnessSetupDraft(created, connectionAdapter);
      const existingAdapterConfig =
        sameHarness && created.adapterConfig && typeof created.adapterConfig === "object"
          ? (created.adapterConfig as Record<string, unknown>)
          : undefined;
      const runtimeConfig = mergeResumedDraftRuntimeConfig({
        created,
        sameHarness,
        connection,
      });

      const isAntigravity = connectionAdapter === "antigravity_runtime";
      const unreleasedAntigravity =
        isAntigravity && !antigravityQualified && !resolvedAntigravityCandidate;

      if (unreleasedAntigravity) {
        // Antigravity without a qualified or candidate runtime cannot pass POST /hire yet.
        // Persist the connected credential onto the draft and drop into runtime.
        const updated = await agentsApi.update(
          created.id,
          { runtimeConfig },
          companyId,
        );
        saved.current = updated;
        cache.setQueryData(queryKeys.agents.detail(updated.id), updated);
        void cache.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
        appearanceDraft.clear();
        if (active.current) onComplete?.(updated);
        return;
      }

      let builtAdapterConfig: Record<string, unknown>;
      const requestAdapterType = isAntigravity ? "fructa_runner" : connectionAdapter;

      if (isAntigravity) {
        const savedModel =
          typeof existingAdapterConfig?.model === "string" && existingAdapterConfig.model.trim()
            ? existingAdapterConfig.model.trim()
            : "";
        let resolvedModel = savedModel || (resolvedAntigravityCandidate?.model ?? "");
        if (!resolvedModel) {
          if (connection.aiConnection?.method === "api_key") {
            resolvedModel = ANTIGRAVITY_API_KEY_DEFAULT_MODEL;
          } else {
            try {
              const discovered = await agentsApi.adapterModels(companyId, "fructa_runner", {
                provider: "acpx",
                acpxAgent: "antigravity",
              });
              resolvedModel = discovered[0]?.id ?? ANTIGRAVITY_API_KEY_DEFAULT_MODEL;
            } catch {
              resolvedModel = ANTIGRAVITY_API_KEY_DEFAULT_MODEL;
            }
          }
        }
        builtAdapterConfig = {
          provider: "acpx",
          acpxAgent: "antigravity",
          acpxPermissionMode: "approve-all",
          lifecycleMode: "per_turn",
          ...(resolvedModel ? { model: resolvedModel } : {}),
          ...(Object.keys(connection.env).length > 0 ? { env: connection.env } : {}),
        };
      } else {
        builtAdapterConfig = getUIAdapter(connectionAdapter).buildAdapterConfig({
          ...defaultCreateValues,
          adapterType: connectionAdapter,
          runner: "auto",
          resolvedRunner: defaultRunner,
          model: connectionAdapter === "codex_local" ? DEFAULT_CODEX_LOCAL_MODEL : "",
          dangerouslySkipPermissions: connectionAdapter === "claude_local",
          dangerouslyBypassSandbox: false,
          envBindings: connection.env,
        });
      }

      const adapterConfig = mergeResumedDraftAdapterConfig({
        existingAdapterConfig,
        builtAdapterConfig,
        connection,
      });

      const hired = await agentsApi.hire(companyId, {
        setupAgentId: created.id,
        name: name.trim() || created.name,
        appearance: appearanceDraft.appearance,
        role: created.role,
        ...(created.reportsTo ? { reportsTo: created.reportsTo } : {}),
        adapterType: requestAdapterType,
        adapterConfig,
        ...(connection.applyStoredClaudeLogin ? { applyStoredClaudeLogin: true } : {}),
        ...(environmentId ? { defaultEnvironmentId: environmentId } : {}),
        runtimeConfig,
      });

      const hiredAgent = hired.agent;
      saved.current = hiredAgent;
      cache.setQueryData(queryKeys.agents.detail(hiredAgent.id), hiredAgent);
      void cache.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
      void cache.invalidateQueries({ queryKey: queryKeys.approvals.list(companyId) });
      appearanceDraft.clear();
      if (active.current) {
        onComplete?.(hiredAgent);
      }
    } catch (cause) {
      if (active.current) {
        setSaveError(cause instanceof Error ? cause.message : "Could not create agent.");
      }
    } finally {
      hiringRef.current = false;
      if (active.current) setHiring(false);
    }
  }

  const showConnectInProgress = step === "connect" || isCoreProviderAdapter(adapterType);
  const progressSteps = [
    { id: "name" as const, label: "Name" },
    { id: "adapter" as const, label: "Adapter" },
    ...(showConnectInProgress ? [{ id: "connect" as const, label: "Connect" }] : []),
  ];
  const activeStepIndex = progressSteps.findIndex((item) => item.id === step);

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent
        className={cn(
          "flex max-h-(--sz-calc-18) flex-col gap-0 overflow-hidden p-0 sm:max-w-(--sz-640px)",
          step === "name" && "sm:max-w-(--sz-560px)",
        )}
      >
        <div
          className="flex items-center gap-3 border-b border-border/60 px-6 py-4 pr-12"
          aria-label="New agent progress"
        >
          <ol className="flex items-center gap-2">
            {progressSteps.map((item, index) => {
              const active = item.id === step;
              const complete = activeStepIndex > index;
              return (
                <li key={item.id} className="flex items-center gap-2">
                  {index > 0 ? (
                    <ChevronRight className="size-3 text-muted-foreground/40" aria-hidden="true" />
                  ) : null}
                  <span
                    className={cn(
                      "flex items-center gap-1.5 text-xs transition-colors duration-200",
                      active
                        ? "font-medium text-foreground"
                        : complete
                          ? "text-muted-foreground"
                          : "text-muted-foreground/60",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-5 items-center justify-center rounded-full border text-[10px] font-semibold transition-colors duration-200",
                        active
                          ? "border-foreground bg-foreground text-background"
                          : complete
                            ? "border-border bg-muted text-muted-foreground"
                            : "border-border/70 text-muted-foreground/70",
                      )}
                    >
                      {complete ? <Check className="size-3" aria-hidden="true" /> : index + 1}
                    </span>
                    {item.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {step === "connect" && companyId && connectionAdapter ? (
          <div className="flex min-h-0 flex-col gap-6 overflow-y-auto px-6 pb-8 sm:px-10">
            <div className="flex flex-col items-center gap-3 text-center">
              {open && <AgentBasicsCharacter />}
              <div className="space-y-1.5">
                <DialogTitle className="text-3xl font-semibold tracking-tight">
                  Connect {CONNECT_SOURCE_NAMES[connectionAdapter] ?? getAdapterDisplay(connectionAdapter).label}
                </DialogTitle>
                <DialogDescription className="text-base">
                  Fructa works with your subscription or API keys.
                </DialogDescription>
              </div>
            </div>

            {environmentError && (
              <p role="alert" className="text-sm text-destructive">
                {environmentError}
              </p>
            )}

            <ProviderAuthStep
              key={companyId}
              companyId={companyId}
              adapterType={connectionAdapter}
              environmentId={loginHostId}
              canLogin={canLogin}
              requiresAgent={loginOnComputer}
              agentId={loginComputer.ownComputer ? activeAgent?.id : undefined}
              loginHostPending={!loginComputer.ready || preparingComputer}
              loginComputerError={loginComputerError}
              onRetryLoginComputer={() => void retryLoginComputer()}
              retryingLoginComputer={retryingLoginComputer}
              localEnvironment={environment?.driver === "local"}
              preparingEnvironment={preparingComputer}
              allowSavedCredentials
              setAsDefaultOnCreate={false}
              showProviderHeader
              availableAdapterTypes={availableCoreAdapterTypes}
              onSwitchProvider={(target) => void switchConnectProvider(target)}
              disabled={hiring || !connectHostReady}
              externalBusy={hiring}
              externalProgressLabel={hiring ? "Creating agent…" : null}
              externalError={saveError}
              advancedSlot={
                <details className="mt-2 space-y-3">
                  <summary className="cursor-pointer text-sm text-muted-foreground">
                    Advanced
                  </summary>
                  <div className="space-y-3 pt-2">
                    <AiConnectionField
                      companyId={companyId}
                      agentName={name.trim()}
                      adapterType={connectionAdapter}
                      environmentId={environmentId ?? undefined}
                      value={advancedBinding}
                      preferAdvanced
                      onChange={(next) => {
                        if (next.mode !== "router") setAdvancedBinding(next);
                        setSaveError(null);
                      }}
                    />
                    {advancedBinding && (
                      <Button
                        type="button"
                        disabled={hiring}
                        onClick={() => void hireAndComplete({ env: {}, aiConnection: advancedBinding })}
                      >
                        Use connection
                      </Button>
                    )}
                  </div>
                </details>
              }
              onBack={() => {
                setAdvancedBinding(undefined);
                setSaveError(null);
                setStep("adapter");
              }}
              onConnected={(connection) => hireAndComplete(connection)}
            />
          </div>
        ) : (
          <form
            className="flex min-h-0 flex-col"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="relative h-[min(500px,calc(100dvh-230px))] min-h-[300px] overflow-hidden">
              <AnimatePresence initial={false}>
                <motion.div
                  key={step}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-0 overflow-y-auto scrollbar-auto-hide px-6 pb-5 sm:px-8"
                >
                  {step === "name" ? (
                    <div className="flex min-h-full flex-col justify-center gap-6 py-4">
                      <div className="flex flex-col items-center gap-4 text-center">
                        <div className="flex size-40 items-center justify-center rounded-2xl border border-border/60 bg-muted/30">
                          {open && <AgentBasicsCharacter />}
                        </div>
                        <div className="space-y-1.5">
                          <DialogTitle className="text-2xl font-semibold tracking-tight">
                            Meet your next agent
                          </DialogTitle>
                          <DialogDescription className="text-sm leading-relaxed">
                            Start with a name. Make them your own.
                          </DialogDescription>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <label htmlFor={id} className="text-sm font-medium">
                          Agent name
                        </label>
                        <Input
                          id={id}
                          autoFocus
                          disabled={saving}
                          maxLength={100}
                          placeholder="e.g. Research Assistant"
                          value={name}
                          onChange={(event) => setName(event.target.value)}
                          className="h-11 rounded-lg border-border/80 bg-card px-3.5 text-[15px] shadow-xs"
                        />
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          You can change this later.
                        </p>
                      </div>
                      {onInvite && (
                        <button
                          type="button"
                          onClick={onInvite}
                          aria-label="Invite an external agent"
                          className="group flex w-full items-center gap-3 rounded-xl border border-border/70 bg-card/70 p-3 text-left transition-[background-color,border-color] duration-150 hover:border-border hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                            <UserPlus className="size-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium">Invite an external agent</span>
                            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                              Connect an agent you already use elsewhere.
                            </span>
                          </span>
                          <ArrowUpRight
                            className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-5 py-4">
                      <div className="flex items-center gap-4">
                        <div className="flex size-20 shrink-0 items-center justify-center rounded-2xl border border-border/60 bg-muted/30">
                          {open && <AgentBasicsCharacter compact />}
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <DialogTitle className="text-2xl font-semibold tracking-tight">
                            Choose how they work
                          </DialogTitle>
                          <DialogDescription className="text-sm leading-relaxed">
                            Pick the CLI or service that runs {name.trim() || "your agent"}. You can change it later.
                          </DialogDescription>
                        </div>
                      </div>
                      <fieldset className="space-y-3">
                        <legend className="sr-only">Adapter</legend>
                        {adaptersView.kind === "loading" || adaptersView.kind === "reconnecting" ? (
                          <p role="status" className="text-sm text-muted-foreground">
                            Loading adapters…
                          </p>
                        ) : null}
                        {adaptersView.kind === "error" ? (
                          <QueryErrorState
                            size="inline"
                            error={adaptersView.error}
                            action="load the adapter list"
                            onRetry={adaptersView.retry}
                            retrying={adaptersView.isFetching}
                          />
                        ) : null}
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <ManagedAiHarnessTiles
                            harnesses={managedHarnesses}
                            selectedChoice={adapterType}
                            disabled={saving}
                            onSelect={setAdapterType}
                          />
                          {choices.map((adapter) => {
                            const display = getAdapterDisplay(adapter.type);
                            return (
                              <label
                                key={adapter.type}
                                className={cn("relative cursor-pointer", saving && "cursor-not-allowed")}
                              >
                                <input
                                  type="radio"
                                  disabled={saving}
                                  name="new-agent-adapter"
                                  value={adapter.type}
                                  checked={adapterType === adapter.type}
                                  onChange={() => setAdapterType(adapter.type)}
                                  className="peer sr-only"
                                />
                                <span
                                  className={cn(
                                    "flex min-h-[64px] items-start gap-3 rounded-lg border p-3 text-left transition-[background-color,border-color,box-shadow] duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-ring",
                                    adapterType === adapter.type
                                      ? "border-foreground/35 bg-accent shadow-xs"
                                      : "border-border bg-card hover:border-border/80 hover:bg-accent/40",
                                    saving && "opacity-50",
                                  )}
                                >
                                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted/60">
                                    <AdapterMark type={adapter.type} className="size-5" />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <span className="truncate text-sm font-medium leading-5">
                                        {display.label}
                                      </span>
                                      {display.recommended ? (
                                        <span className="shrink-0 rounded-full border border-border/70 px-1.5 py-px text-[10px] font-medium text-muted-foreground">
                                          Recommended
                                        </span>
                                      ) : null}
                                    </span>
                                    <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">
                                      {adapter.type === "antigravity_runtime" && !antigravityQualified
                                        ? antigravityCandidate
                                          ? "Candidate"
                                          : "Not available yet"
                                        : display.description}
                                    </span>
                                  </span>
                                  {adapterType === adapter.type ? (
                                    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                                      <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
                                    </span>
                                  ) : null}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
            {saveError && (
              <p role="alert" className="px-6 pb-4 text-sm text-destructive">
                {saveError}
              </p>
            )}
            <div className="flex justify-between gap-4 border-t border-border px-6 py-4">
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => (step === "name" ? onClose() : setStep("name"))}
              >
                {step === "name" ? (
                  "Cancel"
                ) : (
                  <>
                    <ArrowLeft className="size-4" />
                    Back
                  </>
                )}
              </Button>
              <Button
                type="submit"
                disabled={saving || !name.trim() || (step === "adapter" && !validAdapter)}
              >
                {saving
                  ? "Saving…"
                  : step === "name"
                    ? "Choose adapter"
                    : selectedManagedHarness
                      ? "Create agent"
                      : isCoreProviderAdapter(adapterType)
                        ? "Next"
                        : "Configure agent"}
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
