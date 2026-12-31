import { uiStyle } from "@/lib/ui-refresh";
import { ModelSourceMark } from "./onboarding/ModelSourceMark";
import { selectOnboardingModel } from "../lib/onboarding-model-selection";
import { useQueryView } from "@/components/QueryView";
import type { AgentRunner, AgentRunnerChoice, AiConnectionBinding } from "@fructa/shared";
import { needsClaudeSetupQualification, qualifyClaudeSetup } from "../lib/qualify-claude-setup";
import { blocksAgentCreate, runOnboardingConnectionTest } from "../lib/onboarding-connection-test";
import { agentComputerAwaitsHire, agentComputerHostsLogin, useAgentComputerLogin } from "../lib/agent-computer-login";
import { agentHarnessType, agentRunner, ANTIGRAVITY_GENERATED_MODEL_CATALOG, parseManagedAiHarnessChoiceId } from "@fructa/shared";
import { FRUCTA_RUNNER_ACPX_PROFILES } from "@fructa/adapter-utils";
import { adaptersApi, type AdapterInfo } from "../api/adapters";
import { useAgentPrewarm } from "../hooks/useAgentPrewarm";
import { healthApi } from "@/api/health";
import { authApi } from "@/api/auth";
import { cloudInferenceApi } from "@/api/cloud-inference";
import {
  FREE_INFERENCE_ONBOARDING_VARIANT,
  getCloudTrialOnboardingVariant,
  shouldSkipEarlyOnboardingSetupDraft,
  type CloudTrialInferenceStatusCompat,
} from "@/lib/cloud-trial-gate";
import { aiProviderForAdapter } from "./ai-connections/AiConnectionField";
import {
  buildManagedAiHarnessAdapterConfig,
  managedAiHarnessBinding,
  type ManagedAiHarnessOption,
} from "./ai-connections/managed-harness";
import { useConnectionModelsState } from "./ai-connections/useConnectionModels";
import { useManagedAiHarnessChoices } from "./new-agent/ManagedAiHarnessTiles";
import { OnboardingGatewaySetup } from "./onboarding/OnboardingGatewaySetup";
import { OnboardingManagedHarnessStep } from "./onboarding/OnboardingManagedHarnessStep";
import { AppLogo } from "@/pages/apps/AppLogo";
import { randomAgentAppearance, resolveAgentAppearance, agentAppearanceSchema } from "@fructa/shared";
import { OnboardingCharacter } from "./onboarding/OnboardingCharacter";
import { useCallback, useEffect, useLayoutEffect, useState, useMemo, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, usePresence } from "motion/react";
import type {
  AdapterEnvironmentTestResult,
  Agent,
  AgentRole,
  ClaudeOAuthTokenStatusResponse,
  Environment,
  InstanceSettings,
} from "@fructa/shared";
import { AGENT_ROLE_LABELS, preferredLoginEnvironmentId, environmentLoginRequiresAgent, environmentSupportsLoginPty, resolveCloudTrialModel } from "@fructa/shared";
import { ModelDropdown } from "./AgentConfigForm";
import { CONNECT_SOURCE_NAMES } from "./AdapterLoginChrome";
import { matchesAdapterLoginTarget } from "./useAdapterLoginCancellation";
import { beatDelay } from "./onboarding/onboarding-motion";
import { motionEase, motionSeconds } from "@/lib/onboarding-motion-tokens";
import {
  ProviderAuthStep,
  type ProviderAuthAdapterType,
  type ProviderAuthPhase,
  type ProviderConnection,
} from "./provider-auth/ProviderAuthStep";
import { Label } from "./ui/label";
import { Input } from "./ui/input";
import { useLocation, useNavigate, useParams } from "@/lib/router";
import { useDialog } from "../context/DialogContext";
import { useCompany } from "../context/CompanyContext";
import { ApiError } from "../api/client";
import { companiesApi } from "../api/companies";
import { useCompanyListQuery } from "../api/companies-query";
import { agentsApi } from "../api/agents";
import { approvalsApi } from "../api/approvals";
import { agentChatsApi } from "../api/agentChats";
import { environmentsApi } from "../api/environments";
import { companyEnvironmentsQuery } from "../lib/company-environments-query";
import { instanceSettingsApi } from "../api/instanceSettings";
import {
  resolveAdapterTestEnvironmentId,
  resolveLocalDefaultEnvironmentId,
  resolveManagedSandboxEnvironmentId,
} from "../lib/adapter-test-environment";
import { queryKeys } from "../lib/queryKeys";
import { createUuid } from "../lib/uuid";
import { Dialog, DialogPortal } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "../lib/utils";
import { getUIAdapter, listUIAdapters } from "../adapters";
import { isVisualAdapterChoice } from "../adapters/metadata";
import { useDisabledAdaptersSync, useAdapterRegistryLoaded } from "../adapters/use-disabled-adapters";
import { useAdapterCapabilities } from "../adapters/use-adapter-capabilities";
import { getAdapterDisplay } from "../adapters/adapter-display-registry";
import { buildFixedClaudeOAuthBinding, CLAUDE_OAUTH_TOKEN_ENV_KEY } from "./environment-variables-editor/model";
import { defaultCreateValues } from "./agent-config-defaults";
import { onboardingDraftStorage, restoreOnboardingState } from "../lib/onboarding-state";
import { claimOnboardingOffer } from "../lib/onboarding-auto-open";
import { buildNewAgentRuntimeConfig, buildOnboardingAgentRuntimeConfig } from "../lib/new-agent-runtime-config";
import { DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX } from "@fructa/adapter-codex-local";
import {
  canGoBackFromOnboardingStep,
  canJumpToOnboardingStep,
  companyPrefixFromOnboardingPath,
  isOnboardingPath,
  resolveRouteOnboardingOptions,
} from "../lib/onboarding-route";
import { useCloudInstance } from "../hooks/useCloudInstance";
import { useCloudHarnessPolicy } from "../hooks/useCloudHarnessPolicy";
import {
  AGENT_ARC_STEP_LABELS,
  AGENT_ARC_WIZARD_STEPS,
  ONBOARDING_STEP_LABELS,
  ONBOARDING_WIZARD_STEPS,
  Stepper,
  agentArcStepFor,
  onboardingStepPositionFor,
} from "./onboarding/Stepper";
import { AgentPreview } from "./onboarding/AgentPreview";
import { ModelSourceTiles, type CredentialMode, type ModelSource } from "./onboarding/ModelSourceTiles";
import { MobileDesktopNudge, useMobileOnboardingViewport } from "./onboarding/MobileDesktopNudge";
import { cloudDesktopOnboardingUrl } from "../lib/cloud-onboarding-handoff";
import { FooterNav } from "./onboarding/FooterNav";
import { OnboardingHeading } from "./onboarding/OnboardingPrimitives";
import { DEFAULT_AGENT_ROLE } from "../lib/onboarding-agent-role";
import { Badge } from "@/components/ui/badge";
import {
  captureOnboardingAdvancedToggled,
  captureOnboardingApiKeySubmitted,
  captureOnboardingCredentialModeSwitched,
  captureOnboardingLaunchClicked,
  captureOnboardingModelSourceSelected,
  captureOnboardingOAuthProgress,
  captureOnboardingStepCompleted,
  captureOnboardingStepFailed,
  captureOnboardingStepNavigated,
  captureOnboardingStepSubmitted,
  captureOnboardingTrialCtaClicked,
  onboardingAnalyticsStepFor,
  useOnboardingAnalytics,
  type OnboardingAnalyticsOutcome,
} from "@/lib/analytics/onboarding-analytics";
import { useFeatureFlag } from "@/lib/analytics/use-feature-flag";
import { ArrowRight, Check, CornerDownLeft, Cpu, Loader2, Monitor, Network, Sparkles } from "lucide-react";

/** PostHog Experiment flag key for the onboarding step 2 ("Connect a model") heading copy test. */
export const ONBOARDING_CONNECT_MODEL_HEADING_FLAG = "onboarding-connect-model-heading";

export function connectModelHeadingForVariant(variant: string): string {
  return variant === "test" ? "Give your Agent a Brain" : "Connect a model";
}

// Keep exact step numbers (1, 3, 4, 5) to preserve telemetry WIZARD_STEPS and saved localStorage drafts.
type Step = 1 | 3 | 4 | 5;
type AdapterType = string;

const ONBOARDING_ADAPTER_TYPES = new Set<ProviderAuthAdapterType>([
  "claude_local",
  "codex_local",
  "grok_local",
  "gemini_local",
  "kimi_local",
  "hermes_local",
  "pi_local",
  "cursor",
  "antigravity_runtime",
  "opencode_local",
]);

/** These local CLIs only expose API-key onboarding auth. */
const NUMPAD_CONNECTOR_ORDER = [
  "claude_local",
  "codex_local",
  "gemini_local",
  "grok_local",
  "kimi_local",
  "cursor",
  "pi_local",
  "hermes_local",
  "antigravity_runtime",
] as const;
const NUMPAD_SHORTCUTS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const API_KEY_ONLY_ONBOARDING_SOURCES = new Set<string>([
  "gemini_local",
  "kimi_local",
  "hermes_local",
  "pi_local",
  "cursor",
]);

function isOnboardingAdapterType(value: string): value is ProviderAuthAdapterType {
  return ONBOARDING_ADAPTER_TYPES.has(value as ProviderAuthAdapterType);
}

function restoreOnboardingAdapterType(
  savedAdapterType: unknown,
  provider?: unknown,
  savedCopilot?: unknown,
  acpxAgent?: unknown,
): AdapterType {
  if (savedAdapterType === "fructa_runner" && (provider === "antigravity" || (provider === "acpx" && acpxAgent === "antigravity"))) {
    return "antigravity_runtime";
  }
  if (savedAdapterType === "fructa_runner" && savedCopilot !== true && (provider === undefined || provider === "codex")) return "codex_local";
  return typeof savedAdapterType === "string" && isOnboardingAdapterType(savedAdapterType)
    ? savedAdapterType
    : "claude_local";
}

const ONBOARDING_FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[role='radio']:not([aria-disabled='true'])",
  "[role='button']:not([aria-disabled='true'])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function isRenderedFocusable(el: HTMLElement): boolean {
  if (el.closest("[inert]") || el.getAttribute("aria-hidden") === "true") return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function listFocusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(ONBOARDING_FOCUSABLE_SELECTOR))
    .filter(isRenderedFocusable);
}

function firstNonFooterFocusTarget(container: HTMLElement | null): HTMLElement | null {
  if (!container) return null;
  const candidates = listFocusable(container).filter((el) => !el.closest("[data-onboarding-footer]"));
  const preferred = candidates.find((el) =>
    el.matches('input, select, textarea, [role="combobox"], [contenteditable="true"]'),
  );
  if (preferred) return preferred;
  return (
    candidates.find((el) => !/^[←\s]*Back$/i.test(el.textContent?.trim() ?? "")) ??
    null
  );
}

/** True when `value` is a plain object, so callers can spread it as env config. */
function isEnvRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const ANTHROPIC_API_KEY_ENV_KEY = "ANTHROPIC_API_KEY";

/**
 * True when the adapter configuration carries a non-empty ANTHROPIC_API_KEY.
 * The server rejects that key together with the fixed Claude login binding
 * (see `assertClaudeOAuthBindingInvariant` in `server/src/services/secrets.ts`).
 * This checks the built configuration first, so onboarding never sends a
 * hire the server would reject.
 */
function adapterConfigHasAnthropicApiKey(config: Record<string, unknown>): boolean {
  if (!isEnvRecord(config.env)) return false;
  const binding = config.env[ANTHROPIC_API_KEY_ENV_KEY];
  if (typeof binding === "string") return binding.trim().length > 0;
  if (!isEnvRecord(binding)) return false;
  if (binding.type === "plain") {
    return typeof binding.value === "string" && binding.value.trim().length > 0;
  }
  return binding.type === "secret_ref" || binding.type === "user_secret_ref";
}

/**
 * The environment variable each source reads its key from.
 *
 * Named rather than described in the field above it, because the customer knows
 * which key they are holding and does not know where this step will put it. The
 * mapping already existed in this file as prose inside the environment-check
 * hint; this is the same knowledge, in a form the key field can use.
 */
const API_KEY_ENV_KEYS: Record<string, string> = {
  claude_local: ANTHROPIC_API_KEY_ENV_KEY,
  codex_local: "OPENAI_API_KEY",
  grok_local: "XAI_API_KEY",
  gemini_local: "GEMINI_API_KEY",
  kimi_local: "KIMI_MODEL_API_KEY",
  hermes_local: "OPENROUTER_API_KEY",
  pi_local: "OPENROUTER_API_KEY",
  cursor: "CURSOR_API_KEY",
  antigravity_runtime: "GEMINI_API_KEY",
};

function apiKeyEnvKeyFor(adapterType: string): string {
  return API_KEY_ENV_KEYS[adapterType] ?? "API_KEY";
}

type SourceAuthOverride = {
  envKey?: string;
  directEnvKey?: boolean;
  forceApiKey?: boolean;
  extraEnv?: Record<string, string>;
  defaultModel?: string;
  adapterConfig?: Record<string, unknown>;
  apiKeyHelp?: { url: string; label: string; hint?: string };
};

/**
 * Source-specific auth/model behavior layered over a shared harness adapter.
 * Keeps the numberpad catalog product-facing without pretending every provider
 * has its own backend adapter.
 */
const SOURCE_AUTH_OVERRIDES: Record<string, SourceAuthOverride> = {
  claude_local: {
    defaultModel: "claude-opus-5-6",
    apiKeyHelp: {
      url: "https://console.anthropic.com/settings/keys",
      label: "Anthropic API keys",
    },
  },
  codex_local: {
    defaultModel: "gpt-6.1-sol",
    apiKeyHelp: {
      url: "https://platform.openai.com/api-keys",
      label: "OpenAI API keys",
    },
  },
  openrouter: {
    defaultModel: "openrouter/deepseek/deepseek-v4-flash-0731",
    envKey: "OPENROUTER_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    apiKeyHelp: {
      url: "https://openrouter.ai/keys",
      label: "OpenRouter API keys",
    },
  },
  deepseek: {
    envKey: "DEEPSEEK_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    defaultModel: "deepseek-v4.1-flash-1214",
    apiKeyHelp: {
      url: "https://platform.deepseek.com/api_keys",
      label: "DeepSeek API keys",
    },
  },
  grok_local: {
    defaultModel: "grok-4.7",
    apiKeyHelp: {
      url: "https://console.x.ai",
      label: "xAI API keys",
    },
  },
  kilo: {
    envKey: "KILOCODE_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    adapterConfig: { provider: "kilocode" },
    apiKeyHelp: {
      url: "https://kilocode.ai",
      label: "Kilo Code",
    },
  },
  "more:hermes": {
    envKey: "OPENROUTER_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    apiKeyHelp: {
      url: "https://openrouter.ai/keys",
      label: "OpenRouter API keys",
    },
  },
  "more:pi": {
    defaultModel: "openrouter/deepseek/deepseek-v4-flash-0731",
    envKey: "OPENROUTER_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    apiKeyHelp: {
      url: "https://openrouter.ai/keys",
      label: "OpenRouter API keys",
    },
  },
  "more:omp": {
    defaultModel: "openrouter/deepseek/deepseek-v4-flash-0731",
    envKey: "OPENROUTER_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    apiKeyHelp: {
      url: "https://openrouter.ai/keys",
      label: "OpenRouter API keys",
    },
  },
  "more:copilot": {
    envKey: "COPILOT_GITHUB_TOKEN",
    directEnvKey: true,
    forceApiKey: true,
    defaultModel: "gpt-6.1-sol",
    adapterConfig: { provider: "copilot" },
    apiKeyHelp: {
      url: "https://github.com/settings/tokens",
      label: "GitHub tokens",
    },
  },
  "more:kimi": {
    defaultModel: "kimi-code/kimi-for-coding",
    apiKeyHelp: {
      url: "https://platform.moonshot.ai/console/api-keys",
      label: "Kimi API keys",
    },
  },
  "more:qwen": {
    envKey: "DASHSCOPE_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    defaultModel: "qwen3-coder-plus",
    apiKeyHelp: {
      url: "https://bailian.console.alibabacloud.com/",
      label: "Alibaba Cloud Model Studio",
    },
  },
  "more:mistral": {
    envKey: "MISTRAL_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    apiKeyHelp: {
      url: "https://console.mistral.ai/api-keys",
      label: "Mistral API keys",
    },
  },
  "more:openhands": {
    envKey: "OPENHANDS_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    apiKeyHelp: {
      url: "https://app.all-hands.dev/settings/api-keys",
      label: "OpenHands API keys",
    },
  },
  "more:amp": {
    envKey: "AMP_API_KEY",
    directEnvKey: true,
    forceApiKey: true,
    apiKeyHelp: {
      url: "https://ampcode.com/settings",
      label: "Amp settings",
    },
  },
};

type OnboardingProviderPreset = {
  label: string;
  description: string;
  provider: "gateway" | "bedrock" | "local";
  protocol?: "responses" | "messages" | "chat" | "bedrock";
  baseUrl?: string;
  searchTerms?: string;
};

const ONBOARDING_PROVIDER_PRESETS: Record<string, OnboardingProviderPreset> = {
  "provider:zai": {
    label: "Z.ai (GLM 5.3)",
    description: "Coding Plan API key — OpenAI & Anthropic compatible",
    provider: "gateway",
    protocol: "chat",
    baseUrl: "https://api.z.ai/api/paas/v4",
    searchTerms: "zai glm zhipu",
  },
  "provider:minimax": {
    label: "MiniMax (M Plan)",
    description: "MiniMax coding plan endpoint",
    provider: "gateway",
    protocol: "chat",
    baseUrl: "https://api.minimax.io/v1",
    searchTerms: "minimax m plan",
  },
  "provider:mistral": {
    label: "Mistral",
    description: "Mistral API key and models",
    provider: "gateway",
    protocol: "chat",
    baseUrl: "https://api.mistral.ai/v1",
    searchTerms: "mistral",
  },
  "provider:alibaba-qwen": {
    label: "Alibaba Qwen",
    description: "DashScope OpenAI-compatible endpoint",
    provider: "gateway",
    protocol: "chat",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    searchTerms: "qwen dashscope alibaba",
  },
  "provider:groq": {
    label: "Groq",
    description: "Groq API key",
    provider: "gateway",
    protocol: "chat",
    baseUrl: "https://api.groq.com/openai/v1",
    searchTerms: "groq llama",
  },
  "provider:together": {
    label: "Together",
    description: "Together API key",
    provider: "gateway",
    protocol: "chat",
    baseUrl: "https://api.together.xyz/v1",
    searchTerms: "together ai",
  },
  "provider:fireworks": {
    label: "Fireworks",
    description: "Fireworks API key",
    provider: "gateway",
    protocol: "chat",
    baseUrl: "https://api.fireworks.ai/inference/v1",
    searchTerms: "fireworks ai",
  },
  "provider:bedrock": {
    label: "Amazon Bedrock",
    description: "Bedrock API key and AWS region",
    provider: "bedrock",
    protocol: "bedrock",
    searchTerms: "aws bedrock",
  },
  "provider:vertex": {
    label: "Vertex AI",
    description: "Google Cloud Vertex AI gateway",
    provider: "gateway",
    protocol: "chat",
    searchTerms: "google cloud vertex",
  },
  "provider:azure": {
    label: "Azure OpenAI",
    description: "Azure OpenAI-compatible endpoint",
    provider: "gateway",
    protocol: "chat",
    searchTerms: "microsoft azure openai",
  },
  "provider:gateway": {
    label: "Custom gateway",
    description: "Custom OpenAI/Anthropic-compatible gateway",
    provider: "gateway",
    protocol: "chat",
    searchTerms: "custom proxy gateway emissary",
  },
};

export { ONBOARDING_STORAGE_KEY } from "../lib/onboarding-state";

const INCOMPLETE_ONBOARDING_STATE_MESSAGE =
  "Onboarding state is incomplete. Please restart onboarding and try again.";

function afterNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function afterDelay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function waitForAppShell(timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const deadline = performance.now() + timeoutMs;
    const check = () => {
      if (document.querySelector(".fructa-app-shell")) {
        resolve(true);
        return;
      }
      if (performance.now() >= deadline) {
        resolve(false);
        return;
      }
      requestAnimationFrame(check);
    };
    check();
  });
}

const STEP4_DETAIL_MOTION = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: motionSeconds("--onboarding-motion-tag-enter"),
      ease: motionEase("--motion-ease-standard"),
      delay: motionSeconds("--onboarding-motion-label-exit"),
    },
  },
  exit: {
    opacity: 0,
    y: 5,
    transition: {
      duration: motionSeconds("--onboarding-motion-card-exit"),
      ease: motionEase("--motion-ease-standard"),
    },
  },
} as const;

/**
 * One step's content inside AnimatePresence.
 *
 * While exiting, the slide is detached from layout and pinned at its last
 * viewport position so the incoming slide controls the page height from the
 * first frame. The old slide fades out in place while the new one fades in,
 * and the persistent chrome glides once to its new layout position — no
 * intermediate re-centering jump when the outgoing content unmounts.
 */
function TransitioningHeader({
  visible,
  containerRef,
  children,
}: {
  visible: boolean;
  containerRef: { current: HTMLDivElement | null };
  children: ReactNode;
}) {
  const [isPresent, safeToRemove] = usePresence();
  const ref = useRef<HTMLDivElement | null>(null);
  const rectRef = useRef({ top: 0, left: 0, width: 0 });

  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      ref.current = node;
      containerRef.current = node;
    },
    [containerRef],
  );

  useLayoutEffect(() => {
    if (!isPresent || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    rectRef.current = { top: rect.top, left: rect.left, width: rect.width };
  });

  useEffect(() => {
    if (!isPresent && typeof safeToRemove === "function") {
      safeToRemove();
    }
  }, [isPresent, safeToRemove]);

  const exiting = !isPresent || !visible;
  const rect = rectRef.current;

  return (
    <motion.div
      ref={setRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        transition: {
          duration: motionSeconds("--onboarding-motion-card-exit"),
          ease: motionEase("--motion-ease-standard"),
        },
      }}
      transition={{
        duration: motionSeconds("--onboarding-motion-card-enter"),
        ease: motionEase("--motion-ease-standard"),
      }}
      style={
        exiting
          ? {
              position: "fixed",
              top: rect.top,
              left: rect.left,
              width: rect.width,
              zIndex: 35,
              pointerEvents: "none",
            }
          : undefined
      }
      className="relative z-30 w-full shrink-0 [will-change:transform,opacity]"
    >
      {children}
    </motion.div>
  );
}

function OnboardingSlide({
  step,
  children,
}: {
  step: Step;
  children: ReactNode;
}) {
  const [isPresent, safeToRemove] = usePresence();
  const ref = useRef<HTMLDivElement>(null);
  const rectRef = useRef({ top: 0, left: 0, width: 0 });

  useLayoutEffect(() => {
    if (!isPresent || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    rectRef.current = { top: rect.top, left: rect.left, width: rect.width };
  });

  useEffect(() => {
    if (!isPresent && typeof safeToRemove === "function") {
      safeToRemove();
    }
  }, [isPresent, safeToRemove]);

  const exiting = !isPresent;
  const rect = rectRef.current;

  return (
    <motion.div
      ref={ref}
      data-onboarding-slide={step}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        transition: {
          duration: motionSeconds("--onboarding-motion-card-exit"),
          ease: motionEase("--motion-ease-standard"),
        },
      }}
      style={
        exiting
          ? {
              position: "fixed",
              top: rect.top,
              left: rect.left,
              width: rect.width,
              zIndex: 40,
              pointerEvents: "none",
            }
          : undefined
      }
      className="w-full [will-change:opacity]"
    >
      {children}
    </motion.div>
  );
}

/**
 * Thin gate in front of {@link OnboardingWizardInner}. The inner component's
 * ~20 `useState(saved?.x ?? default)` initializers only read `saved` on their
 * very first render, so it must never mount before the restored draft is
 * final, otherwise every field locks to its default and the draft is lost
 * for good. restoreOnboardingState requires the SETTLED companies list (see
 * its JSDoc), so when a saved blob exists we wait for `companiesLoading` to
 * clear before computing `saved` and mounting the inner component at all.
 */
export function OnboardingWizard() {
  // Deliberately does not call `useCompany()`. The list it exposes is the
  // shared cache, which is what this gate must not trust - see below.
  const location = useLocation();
  // Landing on bare `/onboarding` is a fresh start, not a resume: reloading
  // there must open step 1 ("Name your organization") instead of reviving a
  // half-finished agent draft from localStorage. A prefixed route
  // (`/:prefix/onboarding`) still resumes the matching draft.
  const bareOnboardingRoute = isOnboardingPath(location.pathname)
    && companyPrefixFromOnboardingPath(location.pathname) === undefined;

  // Parsed once (not re-parsed by the cleanup effect below) so the restored
  // value and the "should we wipe the blob" decision always agree.
  const rawBlob = useMemo(() => {
    if (bareOnboardingRoute) return undefined;
    const raw = onboardingDraftStorage.read();
    if (!raw) return undefined;
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return null; // malformed: treated as stale below
    }
  }, [bareOnboardingRoute]);

  useEffect(() => {
    if (bareOnboardingRoute) onboardingDraftStorage.clear();
  }, [bareOnboardingRoute]);
  // The ownership gate is closed after the initial validation succeeds, or
  // when no validation is needed. A later company-list invalidation is
  // ordinary background work. If it unmounted the inner wizard then, all of
  // its live useState values would be reconstructed from `rawBlob` above —
  // the value from page load, not the draft the customer just typed — and a
  // successful organization submission would appear to do nothing.
  //
  // A failed validation must remain retryable. A later successful fetch needs
  // to remount the wizard with the now-authorized draft, rather than keeping
  // the defaults it showed while ownership was unknown.
  const [initialDraftValidationComplete, setInitialDraftValidationComplete] = useState(
    rawBlob === undefined || rawBlob === null,
  );

  // Whether this account owns the company the draft names is an authorization
  // question, and the answer has to be about the account asking now.
  //
  // The shared company cache could not answer it at all: one entry for every
  // account, served for thirty seconds after a switch with no loading state and
  // no error, so a check that trusted "not loading, no error" handed one
  // account's draft to the next. The entry is keyed by account now, and that
  // trap is gone with it.
  //
  // What survives is smaller and still worth a request. A cached list is the
  // right account's but can be thirty seconds old, so a company created moments
  // ago in another tab is missing from it — and missing reads as "you do not own
  // this", which deletes the draft rather than withholding it. So this still
  // asks for a list fetched for this mount.
  const companiesQuery = useCompanyListQuery({
    staleTime: 0,
    // Only a *parseable* saved draft poses the question. Without one there is
    // nothing to authorize, and this must not add a request to every wizard
    // mount - nor make the cleanup of unreadable junk wait on an endpoint that
    // has no bearing on whether it is junk.
    enabled: rawBlob !== undefined && rawBlob !== null,
  });

  // Decidable only with a list that succeeded, actually arrived, and that the
  // server was willing to give us.
  //
  // Whose list it is stopped being a question here: the entry is keyed by
  // account, so the previous account's list is unreachable rather than merely
  // rejected. What the checks still answer is whether there is an answer at all,
  // and the reason that matters is the *destructive* branch below — an
  // undecidable draft is withheld and recoverable, but a draft judged
  // not-yours is deleted.
  //
  // `isSuccess`: React Query keeps the last good `data` through a failed
  // refetch, and a retained list is not evidence about now.
  //
  // `staleTime: 0` on the query, still: a cached list is the right account's but
  // can be thirty seconds old, and a company created moments ago in another tab
  // would be missing from it — which reads as "this draft belongs to a company
  // you do not own" and deletes it.
  //
  // `unauthorized`: the query folds 401 and 403 into
  // `{ companies: [], unauthorized: true }` rather than throwing, so an auth
  // blip arrives as a *successful* fetch of an empty list and would otherwise
  // read as "this account owns nothing" and delete the draft.
  const ownershipDecidable =
    companiesQuery.isSuccess &&
    companiesQuery.data !== undefined &&
    !companiesQuery.data.unauthorized;

  const { saved, staleStateDetected } = useMemo(() => {
    if (rawBlob === undefined) return { saved: null, staleStateDetected: false };
    // Unreadable, so junk regardless of who owns what. Judged before the
    // ownership check rather than after it, so clearing it does not wait on a
    // company request that cannot change the answer.
    if (rawBlob === null) return { saved: null, staleStateDetected: true };
    // Not decidable yet, or not decidable at all. Either way: restore nothing,
    // delete nothing. A draft withheld is recoverable on the next load; a
    // draft deleted, or one handed to the wrong account, is not.
    if (!ownershipDecidable) return { saved: null, staleStateDetected: false };
    const restored = restoreOnboardingState(rawBlob, companiesQuery.data!.companies);
    return { saved: restored, staleStateDetected: restored === null };
  }, [rawBlob, ownershipDecidable, companiesQuery.data]);

  // A discarded/malformed state should not sit in storage waiting to confuse
  // the next onboarding attempt (e.g. a different signed-in user).
  useEffect(() => {
    if (!staleStateDetected) return;
    onboardingDraftStorage.clear();
  }, [staleStateDetected]);

  // A saved blob exists and its *initial* verification fetch is still in
  // flight: wait, rather than mount the inner wizard with a premature and
  // unrecoverable guess at the draft. Its ~20 `useState(saved?.x ?? default)`
  // initializers only read `saved` once. After that first mount this is a
  // background refetch, which must not tear down the customer's live state.
  //
  // `isFetching`, not `isLoading`. `isLoading` is false whenever the cache
  // holds retained data, so a refetch over a warm cache would mount the wizard
  // while ownership was still undecidable - and with the wizard open, the
  // persist effect would overwrite the customer's own draft with defaults
  // before the answer arrived. `isFetching` covers the refetch too.
  //
  // While in flight, not on failure. The companies query sets `retry: false`,
  // so a failed fetch stays failed; and with no companies the dashboard offers
  // a "Get Started" button wired to onboarding, which a gate that returned null
  // here would make do nothing at all.
  //
  // Mounting does not cost the draft. The persist effect that would overwrite
  // it is itself gated on `effectiveOnboardingOpen`, so a mounted-but-closed
  // wizard writes nothing. If the wizard is open the customer is onboarding
  // right now, which supersedes the draft anyway.
  const waitForInitialDraftValidation =
    !initialDraftValidationComplete && rawBlob !== undefined && companiesQuery.isFetching;

  useEffect(() => {
    if (
      !initialDraftValidationComplete &&
      ownershipDecidable &&
      !companiesQuery.isFetching
    ) {
      setInitialDraftValidationComplete(true);
    }
  }, [initialDraftValidationComplete, ownershipDecidable, companiesQuery.isFetching]);

  if (waitForInitialDraftValidation) {
    return null;
  }

  return <OnboardingWizardInner saved={saved} />;
}

function OnboardingWizardInner({
  saved,
}: {
  saved: Record<string, unknown> | null;
}) {
  const {
    onboardingOpen,
    onboardingOptions,
    openOnboarding,
    closeOnboarding,
    onboardingRouteDismissed: routeDismissed,
    setOnboardingRouteDismissed: setRouteDismissed,
  } = useDialog();
  const { companies, setSelectedCompanyId, loading: companiesLoading } = useCompany();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { companyPrefix: matchedCompanyPrefix } = useParams<{ companyPrefix?: string }>();
  // This component renders beside `<Routes>`, not inside it (`App.tsx`), so it
  // has no route match and `useParams()` gives nothing. Read the prefix from
  // the pathname, which `useLocation()` supplies without a match. The param is
  // kept first so a future move inside the route tree needs no change here.
  const companyPrefix =
    matchedCompanyPrefix ?? companyPrefixFromOnboardingPath(location.pathname);
  // Managed stacks create organizations on Cloud, so the route below never
  // resolves into the create wizard there — see resolveRouteOnboardingOptions.
  const cloudInstance = useCloudInstance();
  const mobileOnboardingViewport = useMobileOnboardingViewport();

  // Support opening the wizard from a route (e.g. /onboarding or an existing
  // company's "add agent" entry point) in addition to the dialog context.
  const routeOnboardingOptions =
    companyPrefix && companiesLoading
      ? null
      : resolveRouteOnboardingOptions({
          pathname: location.pathname,
          companyPrefix,
          companies,
          cloudManaged: Boolean(cloudInstance),
        });
  const effectiveOnboardingOpen =
    onboardingOpen || (routeOnboardingOptions !== null && !routeDismissed);
  const effectiveOnboardingOptions = onboardingOpen
    ? onboardingOptions
    : routeOnboardingOptions ?? {};

  // Sync disabled adapter types only when the wizard is visible. The wizard is
  // mounted globally, including on /auth, where protected adapter routes are
  // expected to reject signed-out browsers.
  const disabledTypes = useDisabledAdaptersSync({ enabled: effectiveOnboardingOpen });
  const adapterRegistryLoaded = useAdapterRegistryLoaded({ enabled: effectiveOnboardingOpen });
  const harnessPolicy = useCloudHarnessPolicy();
  const { data: allAdapters } = useQuery({
    queryKey: queryKeys.adapters.all,
    queryFn: () => adaptersApi.list(),
    enabled: effectiveOnboardingOpen,
    staleTime: 5 * 60 * 1000,
  });

  // A fresh run opens on step 1 — "Name your organization". The Build / Grow
  // front door and its own step 0 are gone: there is one path now, so the
  // wizard drops the customer straight onto the first real question.
  const initialStep = effectiveOnboardingOptions.initialStep ?? 1;
  const existingCompanyId = effectiveOnboardingOptions.companyId;

  const [step, setStep] = useState<Step>((saved?.step as Step) ?? initialStep);
  const connectModelHeadingVariant = useFeatureFlag(
    ONBOARDING_CONNECT_MODEL_HEADING_FLAG,
    "control",
    { trackExposure: effectiveOnboardingOpen && step === 4 },
  );
  const connectModelHeading = connectModelHeadingForVariant(connectModelHeadingVariant);
  const onboardingStepLabels = useMemo(
    () => [
      ONBOARDING_STEP_LABELS[0],
      ONBOARDING_STEP_LABELS[1],
      connectModelHeading,
      ONBOARDING_STEP_LABELS[3],
    ] as const,
    [connectModelHeading],
  );
  const agentArcStepLabels = useMemo(
    () => [
      AGENT_ARC_STEP_LABELS[0],
      connectModelHeading,
      AGENT_ARC_STEP_LABELS[2],
    ] as const,
    [connectModelHeading],
  );
  // The step this run *entered* on, which bounds how far back it can walk.
  // Captured once, when the wizard opens, for the same reason the step itself
  // is: it derives from queries, so a live read would move the floor under a
  // customer mid-flow — and here that would quietly re-open the "create a
  // company" step to a run that already holds one.
  const [entryStep, setEntryStep] = useState<number>((saved?.step as Step) ?? initialStep);
  /**
   * A page that opens straight onto the agent step — a cloud-managed
   * workspace arriving from Cloud's naming screen, or a reload — plays the
   * hand-off's second half on its first frames rather than mounting cold: the
   * first paint holds the naming step's layout (hero room and content closed),
   * the next frame opens them. `arrival` is fixed for the mount; `arrived`
   * flips once. See heroRoomArrival.
   */
  const arrival = entryStep === 3 && beatDelay(1) > 0;
  const [loading, setLoading] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modelOpen, setModelOpen] = useState(false);

  // Step 1
  const [companyName, setCompanyName] = useState((saved?.companyName as string) ?? "");

  // Step 3
  const [agentName, setAgentName] = useState((saved?.agentName as string) ?? "");
  const [agentAppearance, setAgentAppearance] = useState(() => agentAppearanceSchema.safeParse(saved?.agentAppearance).data ?? randomAgentAppearance());
  const [characterWoken, setCharacterWoken] = useState(false);
  const [agentRole, setAgentRole] = useState<AgentRole>(
    (saved?.agentRole as AgentRole) || DEFAULT_AGENT_ROLE,
  );
  const savedCopilotDraft = saved?.adapterType === "fructa_runner" && saved?.onboardingCopilot === true;
  const [adapterType, setAdapterType] = useState<AdapterType>(() =>
    restoreOnboardingAdapterType(saved?.adapterType, saved?.runnerProvider, saved?.onboardingCopilot),
  );
  const [runner, setRunner] = useState<AgentRunnerChoice>(() => savedCopilotDraft ? "auto" : saved?.runner === "legacy" || saved?.runner === "fructa"
    ? saved.runner : saved?.adapterType === "fructa_runner" && (saved?.runnerProvider === undefined || ["codex", "claude", "acpx"].includes(String(saved?.runnerProvider))) ? "fructa" : "auto");
  const [openedClaudeSessionId, setOpenedClaudeSessionId] = useState<string | null>(() =>
    saved?.step === 4 && saved.adapterType === "claude_local" && saved.credentialMode === "subscription"
      && typeof saved.createdCompanyId === "string" && (!existingCompanyId || existingCompanyId === saved.createdCompanyId)
      && typeof saved.openedClaudeSessionId === "string" ? saved.openedClaudeSessionId : null);
  const [sourcePicked, setSourcePicked] = useState(Boolean(openedClaudeSessionId));
  const [selectedModelSourceId, setSelectedModelSourceId] = useState<string | null>(null);
  const [selectedManagedHarnessKey, setSelectedManagedHarnessKey] = useState<string | null>(null);
  const [desktopNudgeDismissedFor, setDesktopNudgeDismissedFor] = useState<string | null>(null);
  const wizardRef = useRef<HTMLDivElement>(null);
  const modelSourceContainer = useRef<HTMLDivElement>(null);
  const step4DetailRef = useRef<HTMLDivElement>(null);
  const primaryButtonRef = useRef<HTMLButtonElement>(null);
  const [setupNameConflict, setSetupNameConflict] = useState<string | null>(null);
  const [gatewayConnection, setGatewayConnection] = useState<{
    companyId: string; adapterType: string; binding: AiConnectionBinding;
  }>();
  const [providerSetupEntry, setProviderSetupEntry] = useState<{
    sourceId: string;
    preset: OnboardingProviderPreset;
  } | null>(null);
  const [localBaseUrl, setLocalBaseUrl] = useState("");
  const [opencodeConsoleKey, setOpencodeConsoleKey] = useState("");
  const savedNativeRunnerDraft = saved?.adapterType === "fructa_runner" && !savedCopilotDraft;
  const [model, setModel] = useState(
    savedCopilotDraft || (savedNativeRunnerDraft && saved?.runnerProvider !== undefined && !["codex", "claude", "acpx"].includes(String(saved.runnerProvider))) ? "" : (saved?.model as string) ?? "",
  );
  const [adapterEnvResult, setAdapterEnvResult] =
    useState<AdapterEnvironmentTestResult | null>(null);
  const [adapterEnvError, setAdapterEnvError] = useState<string | null>(null);
  const [adapterEnvLoading, setAdapterEnvLoading] = useState(false);
  const [forceUnsetAnthropicApiKey, setForceUnsetAnthropicApiKey] =
    useState(false);
  const [unsetAnthropicLoading, setUnsetAnthropicLoading] = useState(false);
  const [credentialMode, setCredentialMode] = useState<CredentialMode>("subscription");
  const [connectPhase, setConnectPhase] = useState<ProviderAuthPhase>(openedClaudeSessionId ? "ready" : "idle");
  const connectedProviderRef = useRef<ProviderConnection | null>(null);
  const step4PrimarySubmitRef = useRef<(() => void) | null>(null);
  const lastStep4EnterAtRef = useRef(0);

  // Created entity IDs — pre-populate from existing company when skipping step 1
  const [createdCompanyId, setCreatedCompanyId] = useState<string | null>(
    existingCompanyId ?? (saved?.createdCompanyId as string) ?? null
  );
  const [connectAnalyticsOverride, setConnectAnalyticsOverride] = useState<{
    outcome: OnboardingAnalyticsOutcome;
    adapterType: string;
    provider: string;
  } | null>(null);
  const onboardingAnalytics = useOnboardingAnalytics({
    open: effectiveOnboardingOpen,
    step,
    connectOutcome: connectAnalyticsOverride?.outcome ?? (credentialMode === "api" ? "api_key" : "subscription"),
    companyId: createdCompanyId,
    provider: connectAnalyticsOverride?.provider ?? aiProviderForAdapter(adapterType),
    adapterType: connectAnalyticsOverride?.adapterType ?? adapterType,
    role: agentRole,
    connectPhase: sourcePicked ? connectPhase : "idle",
    hadError: Boolean(error),
    stepViewMeta: {
      savedKeysCount: 0,
      hasExistingSubscription: false,
    },
  });
  const [createdCompanyPrefix, setCreatedCompanyPrefix] = useState<
    string | null
  >((saved?.createdCompanyPrefix as string) ?? null);
  const [createdAgentId, setCreatedAgentId] = useState<string | null>((saved?.createdAgentId as string) ?? null);
  useAgentPrewarm({
    agentId: createdAgentId,
    companyId: createdCompanyId,
    source: "onboarding",
    enabled: effectiveOnboardingOpen && Boolean(createdAgentId),
  });
  const [setupAgentId, setSetupAgentId] = useState<string | null>((saved?.setupAgentId as string) ?? null);
  const [setupPrepared, setSetupPrepared] = useState(false);
  const [setupError, setSetupError] = useState(false);
  const [setupAttempt, setSetupAttempt] = useState(0);
  const preparingSetup = useRef(new Set<string>());
  const earlySetupTried = useRef(new Set<string>());
  const [restoredSetup, setRestoredSetup] = useState<Agent | null>(null);
  const setupSave = useRef<Promise<unknown>>(Promise.resolve());

  const routeCompanyIdRef = useRef<string | null>(null);
  const createdCompanyIdRef = useRef<string | null>(null);
  const creatingCompanyRef = useRef(false);
  const hiringAgentRef = useRef<number | null>(null);
  const connectAttemptRef = useRef(0);
  const adapterEnvResultAppliedStoredLoginRef = useRef(false);
  const managedProvider = aiProviderForAdapter(adapterType);
  function managedBindingForStep(override?: ProviderConnection | null): AiConnectionBinding | undefined {
    const activeConnection = override ?? connectedProviderRef.current;
    if (activeConnection?.aiConnection) return activeConnection.aiConnection;
    if (credentialMode === "api" && gatewayConnection?.companyId === createdCompanyId && gatewayConnection.adapterType === adapterType) {
      return gatewayConnection.binding;
    }
    const restoredBinding = restoredSetup?.companyId === createdCompanyId
      && agentHarnessType(restoredSetup.adapterType, restoredSetup.adapterConfig) === agentHarnessType(adapterType, {})
      ? restoredSetup.runtimeConfig?.aiConnection as AiConnectionBinding | undefined : undefined;
    if (restoredBinding?.method === (credentialMode === "api" ? "api_key" : "subscription")) return restoredBinding;
    return undefined;
  }
  const connectionModelState = useConnectionModelsState(
    effectiveOnboardingOpen && step === 4 && credentialMode === "api" && Boolean(gatewayConnection) ? createdCompanyId : null,
    gatewayConnection?.companyId === createdCompanyId && gatewayConnection.adapterType === adapterType ? gatewayConnection.binding : undefined,
    adapterType,
  );
  const connectionModels = connectionModelState.connectionModels;
  const hasGatewaySelection = credentialMode === "api" && gatewayConnection?.companyId === createdCompanyId && gatewayConnection.adapterType === adapterType;
  const connectionSelection = JSON.stringify([createdCompanyId, adapterType, runner, model, credentialMode, gatewayConnection, connectedProviderRef.current?.grantId ?? connectedProviderRef.current?.storedSessionId ?? null]);
  const connectedSelectionRef = useRef<{ agentId: string; selection: string } | null>(null);
  function rememberConnectedSelection(agentId: string) {
    connectedSelectionRef.current = { agentId, selection: connectionSelection };
  }
  if (createdAgentId && connectedSelectionRef.current?.agentId !== createdAgentId) {
    rememberConnectedSelection(createdAgentId);
  }
  const gatewayLookupFailed = hasGatewaySelection && !connectionModelState.refreshing
    && Boolean(connectionModelState.error || (!connectionModels && !connectionModelState.loading));
  const connectionModelReady = (!hasGatewaySelection && !connectionModels) || Boolean(connectionModels
    && (!hasGatewaySelection || (!connectionModelState.error && !connectionModelState.refreshing))
    && model.trim() && (connectionModels.models.length === 0 || connectionModels.models.some(entry => entry.id === model.trim())));
  createdCompanyIdRef.current = createdCompanyId;

  // The step the request wants, mirrored for the same reason. `initialStep` is
  // *derived* - from the company list - so its value changes whenever that
  // query does: a retry, a background refetch, a cache invalidation. An effect that
  // depended on it would re-run on every such change and call setStep, moving
  // a customer who is already mid-flow. Reading it through a ref breaks that
  // dependency, so the effect runs when the wizard *opens* or when the company
  // changes, and takes whatever the step is at that moment.
  const initialStepRef = useRef<Step | undefined>(undefined);
  initialStepRef.current =
    effectiveOnboardingOptions.initialStep === 2
      ? 3
      : effectiveOnboardingOptions.initialStep;
  const openingRequestRef = useRef<{ open: boolean; companyId: string | null; hasOpened: boolean } | null>(null);

  /**
   * Forget everything that describes one particular company.
   *
   * Called when the wizard stops holding a company - the route replaced it, or
   * withdrew it. Both are the same event, and clearing only part of it is what
   * lets the next company skip work it has not done: a kept goal id reads as
   * "this company's mission is already written", and the launch path would
   * link the next company's project to the previous company's goal.
   *
   * The name and the prefix are cleared here too and backfilled again from the
   * company list by the effects below, so they always describe the company in
   * hand rather than the one before it.
   */
  function clearCompanyScopedState() {
    if (openedClaudeSessionId) {
      setOpenedClaudeSessionId(null);
      setSourcePicked(false);
      setConnectPhase("idle");
    }
    setRestoredSetup(null);
    setSelectedManagedHarnessKey(null);
    dismissedLoginResumesRef.current.clear();
    setGatewayConnection(undefined);
    connectedProviderRef.current = null;
    setAgentAppearance(randomAgentAppearance());
    setCreatedCompanyPrefix(null);
    setCompanyName("");
    setCreatedAgentId(null);
    setSetupAgentId(null);
    setSetupPrepared(false);
    setSetupError(false);
  }

  // Sync step and company when onboarding opens with explicit options.
  // Only override saved state when explicit options provide values.
  //
  // The step belongs to the request that opened the wizard, not to the latest
  // value of the expression that produced it - see `initialStepRef` above for
  // why those differ. This effect is therefore keyed on the two things that
  // make a *new* request: the wizard opening, and the company changing.
  // Navigating from one company's onboarding path to another re-decides the
  // step; the same request re-deriving a fresher value does not.
  useEffect(() => {
    const routeCompanyId = effectiveOnboardingOptions.companyId ?? null;
    const previousRequest = openingRequestRef.current;
    openingRequestRef.current = { open: effectiveOnboardingOpen, companyId: routeCompanyId,
      hasOpened: previousRequest?.hasOpened === true || effectiveOnboardingOpen };
    if (!effectiveOnboardingOpen) return;
    if (previousRequest?.open && previousRequest.companyId === routeCompanyId) return;
    const initialRequest = previousRequest?.hasOpened !== true;
    const resumesRouteDraft = initialRequest && !onboardingOpen && saved !== null
      && typeof saved.step === "number" && saved.step >= 1 && saved.step <= 5
      && (routeCompanyId ? routeCompanyId === saved.createdCompanyId : !companyPrefix);
    if (initialStepRef.current && !resumesRouteDraft) {
      setStep(initialStepRef.current);
      setEntryStep(initialStepRef.current);
    }
    if (!previousRequest?.open) {
      const targetEntryStep = initialStepRef.current && !resumesRouteDraft ? initialStepRef.current : step;
      const openSource = resumesRouteDraft
        ? "resume_draft"
        : !onboardingOpen
          ? "route"
          : routeCompanyId
            ? "auto_open"
            : "manual";
      onboardingAnalytics.opened(targetEntryStep, step, {
        companyId: routeCompanyId ?? createdCompanyIdRef.current,
        source: openSource,
        isMobile: mobileOnboardingViewport,
        resumedDraft: resumesRouteDraft,
        hasExistingCompany: Boolean(routeCompanyId || createdCompanyIdRef.current),
      });
    }
    if (routeCompanyId) {
      // Claim ownership only when the route *introduces* a company. A route
      // that merely names the one already in hand - the wizard created it,
      // then the user navigated to that company's onboarding path - has not
      // supplied anything, so it must not take ownership of it. Otherwise
      // navigating on to `/onboarding` would clear work the wizard did.
      if (routeCompanyId !== createdCompanyIdRef.current
        || (initialRequest && typeof saved?.createdCompanyId === "string"
          && routeCompanyId !== saved.createdCompanyId)) {
        setCreatedCompanyId(routeCompanyId);
        clearCompanyScopedState();
      }
      // Ownership is recorded either way, including when the route merely
      // names the company already in hand. Only the clearing above is
      // conditional.
      //
      // This is a deliberate change to the rule the comment above described.
      // Not recording ownership there protected wizard-created work from a
      // later `/onboarding`, but it also meant that company was never
      // withdrawn: create a company on step 1, visit its own onboarding path,
      // then go to `/onboarding`, and the wizard shows "create a company"
      // while still holding the previous one. The next confirmation then
      // writes that customer's new mission into the old company - which is
      // exactly the failure the withdrawal branch below was written to
      // prevent, reached by a path it could not see.
      //
      // Losing the step-1 progress on `/onboarding` is the better error:
      // `/onboarding` is a request to start a company, so honouring it beats
      // silently writing into a different one.
      routeCompanyIdRef.current = routeCompanyId;
      return;
    }
    if (routeCompanyIdRef.current || (initialRequest && companyPrefix && saved?.createdCompanyId)) {
      // The route named a company and now does not - the user navigated from
      // an existing company's onboarding to `/onboarding`, or to a prefix that
      // matches nothing. Drop it. Keeping it leaves the wizard showing step 1,
      // "create a company", while still holding the previous one, so the next
      // confirmation writes into that company instead of making a new one.
      //
      // Only a company this route supplied is cleared. One the wizard created
      // itself, or restored from saved state, is left alone: the ref is null
      // in those cases, and clearing them would discard real progress.
      //
      // Withdrawing a company clears the same state that replacing one does.
      // The two are the same event - this company is no longer the wizard's -
      // and clearing only half of it leaves ids that make the *next* company
      // skip work it has not done.
      setCreatedCompanyId(null);
      routeCompanyIdRef.current = null;
      clearCompanyScopedState();
    }
  }, [effectiveOnboardingOpen, effectiveOnboardingOptions.companyId]);

  // Backfill issue prefix for an existing company once companies are loaded.
  useEffect(() => {
    if (!effectiveOnboardingOpen || !createdCompanyId || createdCompanyPrefix) return;
    const company = companies.find((c) => c.id === createdCompanyId);
    if (company) setCreatedCompanyPrefix(company.issuePrefix);
  }, [effectiveOnboardingOpen, createdCompanyId, createdCompanyPrefix, companies]);

  useEffect(() => {
    if (!effectiveOnboardingOpen || step === 1 || !createdCompanyId || companyName) return;
    const company = companies.find((c) => c.id === createdCompanyId);
    if (company) setCompanyName(company.name);
  }, [effectiveOnboardingOpen, step, createdCompanyId, companyName, companies]);

  // Persist wizard state to localStorage on every change
  useEffect(() => {
    if (!effectiveOnboardingOpen) return;
    const state = {
      step, companyName,
      agentName, agentAppearance, agentRole, adapterType, runner, model,
      // The mode, never the key: this blob is localStorage.
      credentialMode,
      openedClaudeSessionId,
      createdCompanyId, createdCompanyPrefix, createdAgentId, setupAgentId,
    };
    onboardingDraftStorage.write(JSON.stringify(state));
  }, [
    effectiveOnboardingOpen, step, companyName,
    agentName, agentAppearance, agentRole, adapterType, runner, model,
    credentialMode, openedClaudeSessionId,
    createdCompanyId, createdCompanyPrefix, createdAgentId, setupAgentId,
  ]);

  const getCapabilities = useAdapterCapabilities();
  const adapterCaps = getCapabilities(adapterType);

  // Resolve the login environment at render time, so the wizard can decide
  // whether to show the login panel before any adapter test runs. This
  // mirrors the agent configuration form's own resolution, including the
  // managed-sandbox-only redirect (see AgentConfigForm.tsx:618-640). A render
  // must not throw, so a resolver error yields no login environment rather
  // than an error boundary.
  const { data: loginEnvironmentList = [], isSuccess: loginEnvironmentsReady, isFetching: loginEnvironmentsFetching, isError: loginEnvironmentsFailed, refetch: refetchLoginEnvironments } = useQuery(
    companyEnvironmentsQuery(createdCompanyId, {
      enabled: effectiveOnboardingOpen && step === 4,
      refetchOnWindowFocus: true,
    }),
  );
  const { data: instanceSettingsForLogin, isSuccess: loginSettingsReady, isFetching: loginSettingsFetching, isError: loginSettingsFailed, refetch: refetchLoginSettings } = useQuery({
    queryKey: queryKeys.instance.settings,
    queryFn: () => instanceSettingsApi.get(),
    enabled: effectiveOnboardingOpen && step === 4,
  });
  // Wanted across the whole arc, not just the connect step. The progress strip
  // reads it too — see `enteredFromCloud` — and a value fetched only on step 4
  // would let the strip change length as the customer walked through it.
  const { data: experimentalSettingsForLogin, isSuccess: loginPolicyReady, isFetching: loginPolicyFetching, isError: loginPolicyFailed, refetch: refetchLoginPolicy } = useQuery({
    queryKey: queryKeys.instance.experimentalSettings,
    queryFn: () => instanceSettingsApi.getExperimental(),
    enabled: effectiveOnboardingOpen && step >= 3 && step <= 5,
  });
  const { data: onboardingSession, isPending: onboardingSessionPending } = useQuery({
    queryKey: queryKeys.auth.session,
    queryFn: () => authApi.getSession(),
    enabled: effectiveOnboardingOpen,
  });
  const sessionOnboardingVariant =
    (onboardingSession as { onboardingVariant?: string; browserAnalytics?: { onboardingVariant?: string } } | null | undefined)?.onboardingVariant ??
    (onboardingSession as { browserAnalytics?: { onboardingVariant?: string } } | null | undefined)?.browserAnalytics?.onboardingVariant ??
    null;
  const cloudTrialInferenceEnabled = experimentalSettingsForLogin?.enableCloudTrialInference === true;
  const cloudTrialStatusQueryEnabled =
    effectiveOnboardingOpen &&
    step >= 3 &&
    Boolean(createdCompanyId) &&
    (cloudTrialInferenceEnabled ||
      Boolean(cloudInstance) ||
      sessionOnboardingVariant === FREE_INFERENCE_ONBOARDING_VARIANT);
  const { data: cloudTrialStatusRaw, isPending: cloudTrialStatusPending } = useQuery({
    queryKey: queryKeys.cloudInference.status(createdCompanyId ?? "__none__"),
    queryFn: () => cloudInferenceApi.getStatus(createdCompanyId!),
    enabled: cloudTrialStatusQueryEnabled,
  });
  const onboardingVariantPending =
    (effectiveOnboardingOpen && onboardingSessionPending) ||
    (cloudTrialStatusQueryEnabled && cloudTrialStatusPending);
  const cloudTrialStatus = cloudTrialStatusRaw as CloudTrialInferenceStatusCompat | undefined;
  const resolvedOnboardingVariant =
    cloudTrialStatus?.onboardingVariant
      ? getCloudTrialOnboardingVariant(cloudTrialStatus)
      : sessionOnboardingVariant ?? "baseline";
  const isFreeInferenceOnboarding =
    resolvedOnboardingVariant === FREE_INFERENCE_ONBOARDING_VARIANT &&
    (!cloudTrialStatus ||
      cloudTrialStatus.status === "not_issued" ||
      cloudTrialStatus.status === "active");
  const canUseCloudTrialStarter =
    cloudTrialInferenceEnabled &&
    Boolean(cloudTrialStatus) &&
    (cloudTrialStatus?.status === "not_issued" || cloudTrialStatus?.status === "active");
  const [startingCloudTrial, setStartingCloudTrial] = useState(false);
  const trackedTrialExposureCompaniesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!effectiveOnboardingOpen || !createdCompanyId) return;
    if (step !== 4 && !(step === 3 && isFreeInferenceOnboarding)) return;
    if (trackedTrialExposureCompaniesRef.current.has(createdCompanyId)) return;
    trackedTrialExposureCompaniesRef.current.add(createdCompanyId);
    void cloudInferenceApi
      .trackTelemetry(createdCompanyId, {
        event: "onboarding_exposure",
        surface: "onboarding_wizard",
      })
      .catch(() => {
        // Best-effort analytics must never interrupt onboarding.
      });
  }, [effectiveOnboardingOpen, step, createdCompanyId, isFreeInferenceOnboarding]);

  async function leaveOnboardingToChat(companyId: string, agentId: string, prefix: string | null) {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // On route-driven onboarding, navigating away would normally drop the
    // route request and unmount the overlay immediately. Move the open state
    // into the dialog context first so the shell survives long enough to
    // cross-fade into the app route underneath.
    if (!onboardingOpen) {
      openOnboarding(
        effectiveOnboardingOptions.companyId
          ? { companyId: effectiveOnboardingOptions.companyId }
          : {},
      );
    }
    setSelectedCompanyId(companyId, { source: "route_sync" });
    navigate(`${prefix ? `/${prefix}` : ""}/chats/${agentId}`, {
      state: { onboardingWelcome: true },
    });
    if (reducedMotion) {
      reset();
      closeOnboarding();
      return;
    }
    // Mount the app route underneath while the onboarding shell is still fully
    // opaque, then cross-fade the shell out. Wait for the app shell rather than
    // a fixed delay so a lazy route chunk cannot leave a dark gap mid-fade.
    const shellReady = await waitForAppShell(4000);
    await afterNextPaint();
    if (shellReady) await afterDelay(120);
    if (!stillTheSameCompany(companyId)) return;
    setIsExiting(true);
    await afterDelay(460);
    reset();
    closeOnboarding();
  }

  async function handleStartWithCloudTrial(options?: { launchToChat?: boolean }) {
    if (!createdCompanyId || startingCloudTrial || loading) return;
    captureOnboardingTrialCtaClicked({ companyId: createdCompanyId });
    setStartingCloudTrial(true);
    setError(null);
    try {
      let agentId = createdAgentId;
      if (!agentId) {
        const hireName = agentName.trim() || AGENT_ROLE_LABELS[agentRole];
        const trialModel = resolveCloudTrialModel(cloudTrialStatus?.defaultModel);
        await setupSave.current.catch(() => {});
        const hire = await agentsApi.hire(createdCompanyId, {
          ...(setupAgentId ? { setupAgentId } : {}),
          name: hireName,
          appearance: agentAppearance,
          role: agentRole,
          ...(restoredSetup?.companyId === createdCompanyId ? { reportsTo: restoredSetup.reportsTo } : {}),
          adapterType: "fructa_runner",
          adapterConfig: {
            provider: "opencode",
            model: trialModel,
          },
          onboardingFirstAgent: true,
          ...(restoredSetup?.companyId === createdCompanyId && restoredSetup.defaultEnvironmentId
            ? { defaultEnvironmentId: resolvedLoginEnvironmentId }
            : {}),
          runtimeConfig: {
            ...buildNewAgentRuntimeConfig({ heartbeatEnabled: false }),
            cloudTrialInference: true,
          },
        });
        if (hire.approval) {
          await approvalsApi.approve(
            hire.approval.id,
            "Approved during onboarding starter-credit setup.",
          );
          queryClient.invalidateQueries({ queryKey: queryKeys.approvals.list(createdCompanyId) });
        }
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(createdCompanyId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.cloudInference.status(createdCompanyId) });
        agentId = hire.agent.id;
        setCreatedAgentId(agentId);
      }
      setConnectAnalyticsOverride({
        outcome: "cloud_trial",
        adapterType: "fructa_runner",
        provider: "opencode",
      });
      if (options?.launchToChat) {
        await prepareChat(createdCompanyId, agentId).issue;
        captureOnboardingStepCompleted("launch", "succeeded", {
          companyId: createdCompanyId,
          adapterType: "fructa_runner",
          provider: "opencode",
        });
        if (!stillTheSameCompany(createdCompanyId)) return;
        onboardingAnalytics.finished();
        await leaveOnboardingToChat(createdCompanyId, agentId, createdCompanyPrefix);
      } else {
        setStep(5);
      }
    } catch (err) {
      if (options?.launchToChat) {
        captureOnboardingStepCompleted("launch", "failed", { companyId: createdCompanyId });
        captureOnboardingStepFailed({
          step: "launch",
          reason: "launch_failed",
          companyId: createdCompanyId,
          provider: "opencode",
          adapterType: "fructa_runner",
        });
      } else {
        captureOnboardingStepFailed({
          step: "connect_model",
          reason: "cloud_trial_failed",
          companyId: createdCompanyId,
          provider: "opencode",
          adapterType: "fructa_runner",
        });
      }
      setError(err instanceof Error ? err.message : "Could not start right away");
    } finally {
      setStartingCloudTrial(false);
    }
  }
  const loginEnvironmentResolution = useMemo(() => {
    try {
      return { environmentId: resolveAdapterTestEnvironmentId({
        agentDefaultEnvironmentId: restoredSetup?.companyId === createdCompanyId ? restoredSetup.defaultEnvironmentId : null,
        instanceDefaultEnvironmentId: instanceSettingsForLogin?.defaultEnvironmentId ?? null,
        localDefaultEnvironmentId: resolveLocalDefaultEnvironmentId(loginEnvironmentList),
        managedSandboxOnly: experimentalSettingsForLogin?.enableManagedSandboxOnly === true,
        managedSandboxEnvironmentId: resolveManagedSandboxEnvironmentId(loginEnvironmentList),
        visibleEnvironmentIds: loginEnvironmentList.map((environment) => environment.id),
      }), error: null };
    } catch (error) {
      return { environmentId: null, error: error instanceof Error ? error.message : "Could not resolve the execution environment." };
    }
  }, [
    restoredSetup, createdCompanyId,
    instanceSettingsForLogin?.defaultEnvironmentId,
    loginEnvironmentList,
    experimentalSettingsForLogin?.enableManagedSandboxOnly,
  ]);
  const resolvedLoginEnvironmentId = loginEnvironmentResolution.environmentId;
  const loginEnvironmentSettingsReady = loginEnvironmentsReady && loginSettingsReady && loginPolicyReady;
  const runnerDiscovery = useQuery({
    queryKey: queryKeys.adapters.availability(createdCompanyId, resolvedLoginEnvironmentId),
    queryFn: () => adaptersApi.list({ companyId: createdCompanyId!, environmentId: resolvedLoginEnvironmentId }),
    enabled: Boolean(createdCompanyId) && effectiveOnboardingOpen && step === 4
      && loginEnvironmentSettingsReady,
  });
  const runnerDiscoveryView = useQueryView(runnerDiscovery);
  // Automatic selection uses native Claude/Codex on qualified execution targets and
  // silently falls back to legacy on Windows, keeping the same onboarding UI.
  const needsRunnerDiscovery = ["codex_local", "claude_local"].includes(adapterType) && runner === "auto";
  const resolvedRunner = runner === "auto"
    ? runnerDiscovery.data?.find(item => item.type === adapterType)?.defaultRunner
    : runner;
  const runnerDiscoveryReady = !needsRunnerDiscovery
    || (loginEnvironmentSettingsReady
      && runnerDiscovery.isSuccess && resolvedRunner !== undefined);
  const runnerDiscoveryError = needsRunnerDiscovery && (loginEnvironmentsFailed || loginSettingsFailed || loginPolicyFailed)
    ? "Could not load execution environment settings. Retry setup."
    : needsRunnerDiscovery && (runnerDiscoveryView.kind === "error")
      ? "Could not load runner availability. Retry setup."
    : needsRunnerDiscovery && runnerDiscovery.isSuccess && resolvedRunner === undefined
      ? "Runner availability is missing for this harness. Retry setup."
      : null;
  async function retryRunnerAvailability() {
    if (!loginEnvironmentSettingsReady) {
      await Promise.all([refetchLoginEnvironments(), refetchLoginSettings(), refetchLoginPolicy()]);
    } else {
      await runnerDiscovery.refetch();
    }
  }
  const visibleAdapterEnvError = adapterEnvError ?? runnerDiscoveryError;
  const runnerSelectionKey = JSON.stringify([createdCompanyId, resolvedLoginEnvironmentId, adapterType, runner, adapterType === "codex_local" && runner === "auto" ? undefined : resolvedRunner]);
  const runnerSelectionRef = useRef(runnerSelectionKey);
  runnerSelectionRef.current = runnerSelectionKey;
  const resolvedLoginEnvironment = useMemo(
    () =>
      loginEnvironmentList.find((environment) => environment.id === resolvedLoginEnvironmentId) ??
      null,
    [loginEnvironmentList, resolvedLoginEnvironmentId],
  );
  const claudeSetupSelectionKey = JSON.stringify([
    createdCompanyId, adapterType, runner, resolvedRunner, model, credentialMode,
    gatewayConnection, resolvedLoginEnvironmentId, resolvedLoginEnvironment?.config,
  ]);
  const claudeSetupSelectionRef = useRef(claudeSetupSelectionKey);
  claudeSetupSelectionRef.current = claudeSetupSelectionKey;
  const activeClaudeQualification = useRef<{ attempt: number; selection: string } | null>(null);
  useEffect(() => {
    const active = activeClaudeQualification.current;
    if (!active || active.selection === claudeSetupSelectionKey) return;
    activeClaudeQualification.current = null;
    connectAttemptRef.current++;
    hiringAgentRef.current = null;
    setLoading(false);
    setAdapterEnvLoading(false);
    setError("Configuration changed during setup. Connect again to test the current settings.");
  }, [claudeSetupSelectionKey]);
  const adapterSetupSelectionRef = useRef("");
  const adapterEnvErrorSelectionRef = useRef<string | null>(null);
  adapterSetupSelectionRef.current = adapterType === "codex_local" && runner === "auto" && resolvedLoginEnvironment?.driver === "sandbox"
    ? JSON.stringify([createdCompanyId, adapterType, runner, model, credentialMode,
      gatewayConnection, resolvedLoginEnvironmentId, resolvedLoginEnvironment.config]) : "";
  const { data: loginEnvironmentCapabilities } = useQuery({
    queryKey: createdCompanyId
      ? queryKeys.environments.capabilities(createdCompanyId)
      : ["environment-capabilities", "none"],
    queryFn: () => environmentsApi.capabilities(createdCompanyId!),
    enabled:
      Boolean(createdCompanyId) &&
      adapterCaps.login != null &&
      effectiveOnboardingOpen &&
      step === 4,
  });
  // A newly prepared draft can host its own login before the cached company availability includes it.
  const ownLoginCandidate = environmentLoginRequiresAgent(resolvedLoginEnvironment, loginEnvironmentCapabilities) &&
    environmentSupportsLoginPty(resolvedLoginEnvironment, loginEnvironmentCapabilities, adapterType) &&
    preferredLoginEnvironmentId(resolvedLoginEnvironment, adapterType, loginEnvironmentCapabilities?.pluginLoginTargets,
      { ownEnvironmentId: resolvedLoginEnvironmentId, allowAutomatic: false }) === resolvedLoginEnvironmentId;
  const agentSettledOnChoice = (agent: Pick<Agent, "adapterType" | "adapterConfig">) =>
    agentHarnessType(agent.adapterType, agent.adapterConfig) === adapterType
    && (!model.trim() || agent.adapterConfig?.model === model.trim());
  const loginAgentId = createdAgentId ?? setupAgentId;
  const loginAgentQuery = useQuery({
    queryKey: queryKeys.agents.detail(loginAgentId ?? "none"),
    queryFn: () => agentsApi.get(loginAgentId!, createdCompanyId!),
    enabled: ownLoginCandidate && Boolean(loginAgentId) && credentialMode !== "api"
      && effectiveOnboardingOpen && step === 4,
    refetchInterval: (query) => {
      const agent = query.state.data;
      if (query.state.status === "error") return false;
      const instanceDefault = instanceSettingsForLogin?.defaultEnvironmentId ?? null;
      return agent && (agent.lifecycleError || (agentSettledOnChoice(agent)
        && (agentComputerHostsLogin(agent, resolvedLoginEnvironmentId, instanceDefault)
          || agentComputerAwaitsHire(agent, resolvedLoginEnvironmentId, instanceDefault)))) ? false : 500;
    },
  });
  const loginAgent = loginAgentQuery.data?.id === loginAgentId ? loginAgentQuery.data : null;
  const loginAgentSettled = Boolean(loginAgent && agentSettledOnChoice(loginAgent));
  const ownLoginComputerReady = loginAgent && loginAgentSettled &&
    agentComputerHostsLogin(loginAgent, resolvedLoginEnvironmentId, instanceSettingsForLogin?.defaultEnvironmentId ?? null);
  const candidateHostId = preferredLoginEnvironmentId(resolvedLoginEnvironment, adapterType, loginEnvironmentCapabilities?.pluginLoginTargets,
    { ownEnvironmentId: ownLoginComputerReady ? resolvedLoginEnvironmentId : null });
  const loginHost = loginEnvironmentList.find(env => env.id === candidateHostId);
  const candidateSupportsPty = environmentSupportsLoginPty(
    loginHost,
    loginEnvironmentCapabilities,
    adapterType,
  );
  const localLoginHealth = useQuery({ queryKey: queryKeys.health, queryFn: healthApi.get });
  const dismissedLoginResumesRef = useRef<Set<string>>(new Set());
  const managedResumeProvider = aiProviderForAdapter(adapterType);
  const resumeLoginTarget = useMemo(() => {
    if (
      !candidateHostId ||
      (managedResumeProvider !== "anthropic" &&
        managedResumeProvider !== "openai" &&
        managedResumeProvider !== "xai" &&
        managedResumeProvider !== "google")
    ) {
      return null;
    }
    return {
      environmentId: candidateHostId,
      aiConnection: {
        provider: managedResumeProvider,
        method: "subscription" as const,
        name: `My ${CONNECT_SOURCE_NAMES[adapterType] ?? getAdapterDisplay(adapterType).label} subscription`,
        ownership: "personal" as const,
        agentIds: [] as string[],
        allAgents: true,
      },
    };
  }, [adapterType, candidateHostId, managedResumeProvider]);
  const activeOnboardingLoginSessionQuery = useQuery({
    queryKey: [
      "onboarding-active-login-session",
      createdCompanyId ?? "none",
      adapterType,
      candidateHostId ?? "none",
    ],
    queryFn: async ({ signal }) => {
      try {
        const session =
          adapterCaps.login?.panelMode === "submitted_browser_code"
            ? await agentsApi.getActiveClaudeSetupTokenLoginSession(createdCompanyId!, { signal })
            : await agentsApi.getActiveAdapterAuthLoginSession(createdCompanyId!, adapterType, { signal });
        if (!session || !resumeLoginTarget) return null;
        return matchesAdapterLoginTarget(session, resumeLoginTarget) ? session : null;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
    gcTime: 0,
    staleTime: 0,
    enabled:
      effectiveOnboardingOpen &&
      step === 4 &&
      !sourcePicked &&
      !selectedManagedHarnessKey &&
      Boolean(createdCompanyId) &&
      candidateSupportsPty &&
      Boolean(resumeLoginTarget) &&
      adapterType !== "antigravity_runtime" &&
      isOnboardingAdapterType(adapterType),
  });
  useEffect(() => {
    const session = activeOnboardingLoginSessionQuery.data;
    if (!session || sourcePicked || selectedManagedHarnessKey || step !== 4) return;
    if (dismissedLoginResumesRef.current.has(session.sessionId)) return;
    setCredentialMode("subscription");
    setSourcePicked(true);
  }, [activeOnboardingLoginSessionQuery.data, selectedManagedHarnessKey, sourcePicked, step]);
  useEffect(() => {
    hiringAgentRef.current = null;
    if (step === 4) {
      setLoading(false);
      setAdapterEnvLoading(false);
    }
    return () => { connectAttemptRef.current++; };
  }, [effectiveOnboardingOpen, createdCompanyId, adapterType, credentialMode, selectedManagedHarnessKey, step]);

  const candidateRequiresAgent = environmentLoginRequiresAgent(loginHost, loginEnvironmentCapabilities);
  const loginComputer = useAgentComputerLogin({
    required: candidateRequiresAgent && candidateHostId === resolvedLoginEnvironmentId,
    agent: loginAgent,
    environmentId: candidateHostId,
    instanceDefaultEnvironmentId: instanceSettingsForLogin?.defaultEnvironmentId ?? null,
    settled: loginAgentSettled,
    holdKey: JSON.stringify([adapterType, model.trim()]),
  });
  const loginComputerReadFailed = candidateRequiresAgent && !loginComputer.ready && loginAgentQuery.isError;
  const loginComputerError = !candidateRequiresAgent || loginComputer.ready ? null
    : loginComputerReadFailed ? "Could not check your agent's computer." : loginAgent?.lifecycleError ?? null;
  const [retryingLoginComputer, setRetryingLoginComputer] = useState(false);
  async function retryLoginComputer() {
    if (!createdCompanyId || retryingLoginComputer) return;
    setRetryingLoginComputer(true);
    try {
      if (loginComputerReadFailed || !loginAgent) {
        await loginAgentQuery.refetch();
        return;
      }
      const agent = await agentsApi.retryLifecycle(loginAgent.id, createdCompanyId);
      queryClient.setQueryData(queryKeys.agents.detail(agent.id), agent);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not retry preparing your agent's computer.");
    } finally {
      setRetryingLoginComputer(false);
    }
  }

  const isAntigravity = adapterType === "antigravity_runtime";
  const requestAdapterType = isAntigravity ? "fructa_runner" : adapterType;
  const nativeRunnerAdapter = (runnerDiscovery.data ?? allAdapters)?.find(
    (adapter) =>
      adapter.type === "fructa_runner" &&
      adapter.loaded &&
      !adapter.disabled &&
      adapter.supportedRunners?.length !== 0,
  );
  const antigravityQualified = FRUCTA_RUNNER_ACPX_PROFILES.some(
    (profile) => profile.value === "antigravity" && profile.qualified,
  );
  const antigravityCandidate = nativeRunnerAdapter?.candidateHarnesses?.find(
    (candidate) => candidate.agent === "antigravity",
  );
  const antigravityAvailable =
    (!cloudInstance || harnessPolicy.isCloudRunnerProviderAllowed("antigravity")) &&
    Boolean(nativeRunnerAdapter) &&
    (!nativeRunnerAdapter?.supportedAdapters || nativeRunnerAdapter.supportedAdapters.includes("antigravity_runtime")) &&
    (antigravityQualified || Boolean(antigravityCandidate));

  const recommendedAdapters = useMemo(() => {
    const listed = listUIAdapters()
      .filter((a) =>
        isOnboardingAdapterType(a.type) &&
        !disabledTypes.has(a.type) &&
        isVisualAdapterChoice(a.type)
      )
      .map((a) => ({ ...getAdapterDisplay(a.type), type: a.type }));
    if (antigravityAvailable) {
      listed.push({ ...getAdapterDisplay("antigravity_runtime"), type: "antigravity_runtime" });
    }
    const local = listed.find((adapter) => adapter.type === "opencode_local");
    const connectors = listed
      .filter((adapter) => adapter.type !== "opencode_local")
      .sort((a, b) => {
        const indexA = NUMPAD_CONNECTOR_ORDER.indexOf(a.type as (typeof NUMPAD_CONNECTOR_ORDER)[number]);
        const indexB = NUMPAD_CONNECTOR_ORDER.indexOf(b.type as (typeof NUMPAD_CONNECTOR_ORDER)[number]);
        if (indexA === -1 && indexB === -1) return 0;
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        return indexA - indexB;
      });
    return [
      ...connectors.slice(0, NUMPAD_SHORTCUTS.length),
      ...(local ? [local] : []),
      ...connectors.slice(NUMPAD_SHORTCUTS.length),
    ];
  }, [disabledTypes, antigravityAvailable]);
  const offeredSourceTypes = useMemo(() => new Set(recommendedAdapters.map((a) => a.type)), [recommendedAdapters]);
  const availableManagedBaseHarnesses = useMemo(() => {
    const listedAdapters = runnerDiscovery.data ?? allAdapters;
    if (listedAdapters && listedAdapters.length > 0) {
      return listedAdapters
        .filter(
          (adapter) =>
            adapter.loaded &&
            !adapter.disabled &&
            adapter.supportedRunners?.length !== 0 &&
            !disabledTypes.has(adapter.type) &&
            (!cloudInstance || harnessPolicy.isCloudHarnessAllowed(adapter.type)),
        )
        .map((adapter) => adapter.type);
    }
    return listUIAdapters()
      .filter(
        (adapter) =>
          !disabledTypes.has(adapter.type) &&
          (!cloudInstance || harnessPolicy.isCloudHarnessAllowed(adapter.type)),
      )
      .map((adapter) => adapter.type);
  }, [allAdapters, cloudInstance, disabledTypes, harnessPolicy, runnerDiscovery.data]);
  const managedHarnesses = useManagedAiHarnessChoices({
    companyId: createdCompanyId,
    open: effectiveOnboardingOpen && step === 4,
    availableBaseHarnesses: availableManagedBaseHarnesses,
  });
  const activeManagedHarness = useMemo(
    () =>
      selectedManagedHarnessKey
        ? managedHarnesses.find((item) => item.pluginKey === selectedManagedHarnessKey) ?? null
        : null,
    [managedHarnesses, selectedManagedHarnessKey],
  );
  const modelSourceTiles = useMemo<ModelSource[]>(() => {
    const byType = new Map(recommendedAdapters.map((adapter) => [adapter.type, adapter]));
    const tile = (
      id: string,
      adapterType: string,
      options: {
        label?: string;
        icon?: ReactNode;
        shortcut?: number;
        more?: boolean;
        moreGroup?: "harness" | "provider";
        description?: string;
        searchTerms?: string;
      } = {},
    ): ModelSource | null => {
      const adapter = byType.get(adapterType);
      if (!adapter) return null;
      return {
        id,
        label: options.label ?? CONNECT_SOURCE_NAMES[adapterType] ?? adapter.label,
        icon: options.icon ?? <ModelSourceMark type={adapterType} Fallback={adapter.icon} />,
        shortcut: options.shortcut,
        adapterType,
        more: options.more,
        moreGroup: options.moreGroup,
        description: options.description,
        searchTerms: options.searchTerms,
      };
    };
    const brandIcon = (file: string) => (
      <img
        src={`/brands/connectors/${file}`}
        alt=""
        className="size-full object-contain"
      />
    );
    const openRouterIcon = (
      <img
        src="/brands/apps/openrouter-dark.svg"
        alt=""
        className="size-full object-contain"
      />
    );
    const geminiAdapter = antigravityAvailable ? "antigravity_runtime" : "gemini_local";
    const primary = [
      tile("claude_local", "claude_local", { shortcut: 1, label: "Claude" }),
      tile("codex_local", "codex_local", { shortcut: 2, label: "OpenAI" }),
      tile("gemini", geminiAdapter, {
        shortcut: 3,
        label: "Gemini",
        icon: <ModelSourceMark type="gemini_local" Fallback={Cpu} />,
      }),
      tile("openrouter", "pi_local", {
        label: "OpenRouter",
        icon: openRouterIcon,
        shortcut: 4,
        description: "One API key for frontier models",
        searchTerms: "router openrouter",
      }),
      tile("deepseek", "hermes_local", {
        label: "DeepSeek",
        icon: brandIcon("deepseek.svg"),
        shortcut: 5,
        description: "DeepSeek V4 API key",
        searchTerms: "deepseek",
      }),
      tile("grok_local", "grok_local", { shortcut: 6, label: "Grok" }),
      tile("opencode", "opencode_local", {
        shortcut: 7,
        label: "OpenCode",
        description: "OpenCode Console, Go, or BYOK",
        searchTerms: "opencode zen console go",
      }),
      tile("kilo", "hermes_local", {
        label: "Kilo Code",
        icon: brandIcon("kilocode.svg"),
        shortcut: 8,
        description: "Kilo Gateway, BYOK, or sign in",
        searchTerms: "kilo code kilocode",
      }),
      tile("local", "opencode_local", {
        shortcut: 9,
        label: "Local",
        icon: <Cpu className="size-5" />,
        description: "Ollama, LM Studio, llama.cpp, Docker, Jan",
        searchTerms: "local ollama lm studio llama.cpp docker jan",
      }),
    ].filter((entry): entry is ModelSource => Boolean(entry));
    const moreHarnesses = [
      tile("more:hermes", "hermes_local", {
        label: "Hermes",
        more: true,
        moreGroup: "harness",
        description: "No bundled model — uses OpenRouter or Nous Portal",
        searchTerms: "hermes nous",
      }),
      tile("more:pi", "pi_local", {
        label: "Pi",
        more: true,
        moreGroup: "harness",
        description: "~/.pi/agent/auth.json — /login or API key",
        searchTerms: "pi",
      }),
      tile("more:omp", "pi_local", {
        label: "omp",
        icon: brandIcon("omp.svg"),
        more: true,
        moreGroup: "harness",
        description: "~/.pi/agent/auth.json — omp CLI",
        searchTerms: "omp oh my pi",
      }),
      tile("more:copilot", "hermes_local", {
        label: "GitHub Copilot CLI",
        icon: <ModelSourceMark type="copilot_runtime" Fallback={Cpu} />,
        more: true,
        moreGroup: "harness",
        description: "copilot login, COPILOT_GITHUB_TOKEN, or gh auth",
        searchTerms: "copilot github",
      }),
      tile("more:kimi", "kimi_local", {
        label: "Kimi Code (kimi)",
        more: true,
        moreGroup: "harness",
        description: "~/.kimi-code/config.toml — OAuth or KIMI_MODEL_API_KEY",
        searchTerms: "kimi moonshot kimi-code",
      }),
      tile("more:qwen", "hermes_local", {
        label: "Qwen Code",
        icon: brandIcon("qwen.svg"),
        more: true,
        moreGroup: "harness",
        description: "Qwen OAuth or DASHSCOPE_API_KEY",
        searchTerms: "qwen dashscope alibaba",
      }),
      tile("more:mistral", "hermes_local", {
        label: "Mistral Vibe (vibe)",
        icon: brandIcon("mistral.svg"),
        more: true,
        moreGroup: "harness",
        description: "MISTRAL_API_KEY or ~/.vibe/.env",
        searchTerms: "mistral vibe",
      }),
      tile("more:openhands", "hermes_local", {
        label: "OpenHands",
        icon: brandIcon("openhands.svg"),
        more: true,
        moreGroup: "harness",
        description: "OpenHands CLI harness",
        searchTerms: "openhands",
      }),
      tile("more:amp", "hermes_local", {
        label: "Amp",
        icon: brandIcon("amp.svg"),
        more: true,
        moreGroup: "harness",
        description: "amp login or AMP_API_KEY",
        searchTerms: "amp ampcode",
      }),
      tile("antigravity", "antigravity_runtime", {
        label: "Antigravity",
        icon: <ModelSourceMark type="antigravity_runtime" Fallback={Cpu} />,
        more: true,
        moreGroup: "harness",
        description: "Direct Antigravity (agy) runtime",
        searchTerms: "antigravity agy google",
      }),
    ].filter((entry): entry is ModelSource => Boolean(entry));
    const providerIcons: Record<string, string> = {
      "provider:zai": "zai.svg",
      "provider:minimax": "minimax.svg",
      "provider:mistral": "mistral.svg",
      "provider:alibaba-qwen": "qwen.svg",
      "provider:groq": "groq.svg",
      "provider:together": "together.png",
      "provider:fireworks": "fireworks.svg",
      "provider:vertex": "vertex.svg",
      "provider:azure": "azure.svg",
      "provider:gateway": "gateway.svg",
    };
    const moreProviders: ModelSource[] = Object.entries(ONBOARDING_PROVIDER_PRESETS).map(
      ([id, preset]) => ({
        id,
        label: preset.label,
        icon:
          id === "provider:bedrock" ? (
            <img src="/brands/apps/bedrock.svg" alt="" className="size-full object-contain" />
          ) : providerIcons[id] ? (
            brandIcon(providerIcons[id])
          ) : preset.provider === "local" ? (
            <Monitor className="size-5" />
          ) : (
            <Cpu className="size-5" />
          ),
        more: true,
        moreGroup: "provider",
        description: preset.description,
        searchTerms: preset.searchTerms,
      }),
    );
    const managedTiles: ModelSource[] = managedHarnesses.map((managed) => ({
      id: managed.choiceId,
      label: managed.label,
      icon: (
        <AppLogo
          name={managed.label}
          brandKey={managed.slug}
          logoUrl={managed.logoUrl}
          darkLogoUrl={managed.darkLogoUrl}
          size={24}
          compact
        />
      ),
      more: true,
      moreGroup: "harness",
      description: "Managed harness — no sign-in or key needed",
    }));
    return [...primary, ...moreHarnesses, ...moreProviders, ...managedTiles];
  }, [recommendedAdapters, managedHarnesses, antigravityAvailable]);
  const modelSourceAdapterById = useMemo(
    () =>
      new Map(
        modelSourceTiles.map((source) => [source.id, source.adapterType ?? source.id]),
      ),
    [modelSourceTiles],
  );

  // Model list for the OpenCode harness tile. OpenCode discovers whatever the
  // machine's OpenCode config exposes; the Local slot uses direct port probes.
  const localModelsQuery = useQuery({
    queryKey: ["onboarding-opencode-models", createdCompanyId],
    queryFn: () => agentsApi.adapterModels(createdCompanyId!, "opencode_local", { refresh: true }),
    enabled:
      effectiveOnboardingOpen &&
      step === 4 &&
      Boolean(createdCompanyId) &&
      adapterType === "opencode_local" &&
      selectedModelSourceId !== "local",
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const localModels = localModelsQuery.data;
  useEffect(() => {
    if (!effectiveOnboardingOpen || step !== 4 || adapterType !== "opencode_local" || selectedModelSourceId === "local" || model.trim()) return;
    if (!localModels?.length) return;
    const preferred =
      localModels.find((entry) => entry.id.startsWith("local/") && entry.id.includes("qwopus"))
      ?? localModels.find((entry) => entry.id.startsWith("local/"))
      ?? localModels.find((entry) => entry.id.includes("qwopus"))
      ?? localModels[0];
    if (preferred) setModel(preferred.id);
  }, [effectiveOnboardingOpen, step, adapterType, selectedModelSourceId, model, localModels]);

  const sourceSelected =
    sourcePicked &&
    (selectedManagedHarnessKey
      ? Boolean(activeManagedHarness)
      : recommendedAdapters.some((opt) => opt.type === adapterType));
  const sourceSelectedRef = useRef(sourceSelected);
  sourceSelectedRef.current = sourceSelected;
  const activeSourceAuth = selectedModelSourceId
    ? SOURCE_AUTH_OVERRIDES[selectedModelSourceId]
    : undefined;
  const localRunnerProbe = useQuery({
    queryKey: ["onboarding-local-runners"],
    queryFn: () => adaptersApi.listLocalRunners(),
    enabled: effectiveOnboardingOpen && step === 4 && sourceSelected && selectedModelSourceId === "local",
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  useEffect(() => {
    if (!effectiveOnboardingOpen || step !== 4 || selectedModelSourceId !== "local") return;
    const online = (localRunnerProbe.data ?? [])
      .flatMap((runner) =>
        runner.models
          .filter((entry) => entry.online !== false)
          .map((entry) => ({ id: entry.id, baseUrl: runner.baseUrl })),
      );
    if (online.length === 0) return;
    const current = online.find((entry) => entry.id === model.trim());
    if (current) {
      if (!localBaseUrl.trim()) setLocalBaseUrl(current.baseUrl);
      return;
    }
    setModel(online[0].id);
    setLocalBaseUrl(online[0].baseUrl);
  }, [effectiveOnboardingOpen, step, selectedModelSourceId, localRunnerProbe.data, model, localBaseUrl]);
  useEffect(() => {
    if (selectedManagedHarnessKey && !activeManagedHarness) {
      setSelectedManagedHarnessKey(null);
      setSourcePicked(false);
      setConnectPhase("idle");
    }
  }, [activeManagedHarness, selectedManagedHarnessKey]);

  const desktopOnboardingDestination = cloudInstance && mobileOnboardingViewport
    ? cloudDesktopOnboardingUrl(cloudInstance, window.location.origin)
    : null;
  const mobileDesktopHandoffAvailable = Boolean(desktopOnboardingDestination
    && createdCompanyId && !sourcePicked && !setupAgentId && !createdAgentId
    && desktopNudgeDismissedFor !== createdCompanyId);
  const mobileDesktopHandoffAvailableRef = useRef(mobileDesktopHandoffAvailable);
  mobileDesktopHandoffAvailableRef.current = mobileDesktopHandoffAvailable;

  useEffect(() => {
    if ((step !== 3 && step !== 4) || !createdCompanyId || !setupAgentId || createdAgentId || setupPrepared
      || preparingSetup.current.has(createdCompanyId) || setupError) return;
    const companyId = createdCompanyId;
    const id = setupAgentId;
    preparingSetup.current.add(companyId);
    void agentsApi.get(id, companyId).then(agent => {
      if (!stillTheSameCompany(companyId)) return;
      if (agent.id !== id || agent.companyId !== companyId
        || agent.pauseReason !== "setup" || agent.metadata?.setupAdapterPending !== true) {
        setSetupAgentId(current => current === id ? null : current);
        return;
      }
      if (agent.name !== AGENT_ROLE_LABELS[agent.role]) setAgentName(current => current.trim() ? current : agent.name);
      setSetupPrepared(true);
    }).catch(() => {
      if (stillTheSameCompany(companyId)) setSetupAgentId(current => current === id ? null : current);
    }).finally(() => {
      preparingSetup.current.delete(companyId);
      setSetupAttempt(attempt => attempt + 1);
    });
  }, [step, createdCompanyId, setupAgentId, createdAgentId, setupPrepared, setupError]);

  useEffect(() => {
    if (step !== 3 || !createdCompanyId || !adapterRegistryLoaded || setupAgentId || createdAgentId
      || setupPrepared || preparingSetup.current.has(createdCompanyId) || earlySetupTried.current.has(createdCompanyId)
      || setupError || mobileDesktopHandoffAvailable
      || shouldSkipEarlyOnboardingSetupDraft({ isFreeInferenceOnboarding, onboardingVariantPending })) return;
    const companyId = createdCompanyId;
    earlySetupTried.current.add(companyId);
    preparingSetup.current.add(companyId);
    const id = createUuid();
    void (async () => {
      if ((await agentsApi.list(companyId)).some(agent => agent.status !== "terminated")) return null;
      const provisionalAdapter = disabledTypes.has("process") ? recommendedAdapters[0]?.type : "process";
      if (!provisionalAdapter || !stillTheSameCompany(companyId) || mobileDesktopHandoffAvailableRef.current) return null;
      const wireAdapterType = provisionalAdapter === "antigravity_runtime" ? "fructa_runner" : provisionalAdapter;
      const wireAdapterConfig = provisionalAdapter === "antigravity_runtime" ? { provider: "acpx", acpxAgent: "antigravity" } : {};
      setSetupAgentId(id);
      return agentsApi.create(companyId, {
        setupId: id, name: AGENT_ROLE_LABELS[agentRole], appearance: agentAppearance,
        role: agentRole, adapterType: wireAdapterType, adapterConfig: wireAdapterConfig,
        metadata: { setupAdapterPending: true },
        onboardingFirstAgent: true, runtimeConfig: buildNewAgentRuntimeConfig({ heartbeatEnabled: false }),
      });
    })().then(agent => {
      if (!agent || !stillTheSameCompany(companyId)) return;
      setSetupAgentId(agent.id);
      if (agent.pauseReason !== "setup" && agent.status !== "pending_approval") setCreatedAgentId(agent.id);
      setSetupPrepared(true);
      void queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
    }).catch(() => {
      if (stillTheSameCompany(companyId)) setSetupAgentId(current => current === id ? null : current);
    }).finally(() => {
      preparingSetup.current.delete(companyId);
      setSetupAttempt(attempt => attempt + 1);
    });
  }, [step, createdCompanyId, adapterRegistryLoaded, setupAgentId, createdAgentId, setupPrepared, setupError, mobileDesktopHandoffAvailable, isFreeInferenceOnboarding, onboardingVariantPending]);

  useEffect(() => {
    if (step !== 4 || !createdCompanyId || !agentName.trim() || !adapterRegistryLoaded
      || mobileDesktopHandoffAvailable
      || createdAgentId || setupPrepared || preparingSetup.current.has(createdCompanyId) || setupError
      || (!sourceSelected && setupNameConflict === JSON.stringify([createdCompanyId, agentName.trim().toLowerCase()]))) return;
    const companyId = createdCompanyId;
    preparingSetup.current.add(companyId);
    const id = setupAgentId ?? createUuid();
    let restoring = Boolean(setupAgentId);
    void (async () => {
      if (!setupAgentId) {
        // Only a persisted setup ID identifies an unfinished record for reuse.
        const sameName = (await agentsApi.list(companyId)).filter(agent =>
          agent.status !== "terminated" && agent.pauseReason !== "setup"
          && agent.name.trim().toLowerCase() === agentName.trim().toLowerCase());
        const existing = sourceSelected ? sameName.find(agent => agentHarnessType(agent.adapterType, agent.adapterConfig)
          === (activeManagedHarness ? activeManagedHarness.baseHarness : agentHarnessType(adapterType))) : undefined;
        if (existing) { restoring = true; return existing; }
        // A same-name record may already be complete; choose its provider before adopting it.
        if (!sourceSelected && sameName.length) {
          setSetupNameConflict(JSON.stringify([companyId, agentName.trim().toLowerCase()]));
          return null;
        }
      }
      const provisionalAdapter = disabledTypes.has("process")
        ? (recommendedAdapters[0]?.type ?? managedHarnesses[0]?.baseHarness)
        : "process";
      if (!sourceSelected && !provisionalAdapter) throw new Error("No agent adapters are available on this instance.");
      const createAdapter = sourceSelected
        ? (activeManagedHarness ? activeManagedHarness.baseHarness : adapterType)
        : provisionalAdapter!;
      const wireCreateAdapter = createAdapter === "antigravity_runtime" ? "fructa_runner" : createAdapter;
      const wireCreateConfig = sourceSelected && activeManagedHarness
        ? buildManagedAiHarnessAdapterConfig(activeManagedHarness)
        : createAdapter === "antigravity_runtime"
          ? { provider: "acpx", acpxAgent: "antigravity" }
          : {};
      if (!stillTheSameCompany(companyId) || mobileDesktopHandoffAvailableRef.current) return null;
      setSetupAgentId(id);
      return agentsApi.create(companyId, {
      setupId: id, name: agentName.trim() || AGENT_ROLE_LABELS[agentRole], appearance: agentAppearance,
      role: agentRole, adapterType: wireCreateAdapter,
      // The name-only record is held in setup and has no selected harness yet.
      // Apply the runner only once a real source is chosen; sending a native
      // runner with the provisional process adapter is an invalid combination.
      ...(sourceSelected && !activeManagedHarness && createAdapter !== "antigravity_runtime" ? { runner } : {}),
      adapterConfig: wireCreateConfig,
      metadata: { setupAdapterPending: !sourceSelected },
      onboardingFirstAgent: true, runtimeConfig: buildNewAgentRuntimeConfig({ heartbeatEnabled: false }),
      });
    })().then(agent => {
      if (!agent || !stillTheSameCompany(companyId)) return;
      if (agent.pauseReason === "setup" || agent.status === "pending_approval") {
        setSetupAgentId(agent.id);
        if (!restoring && agent.name) setAgentName(current => current.trim() === agentName.trim() ? agent.name : current);
        if (restoring && agent.adapterConfig) {
          setRestoredSetup(agent);
          if (!(agent.metadata?.setupAdapterPending === true && agentName.trim())) {
            setAgentName(agent.name);
            setAgentRole(agent.role);
            setAgentAppearance(resolveAgentAppearance(agent.appearance, agent.id));
          }
          const config = agent.adapterConfig;
          if (agent.metadata?.setupAdapterPending === true) {
            setRunner("auto");
            setModel("");
          } else {
            const restoredHarness = agentHarnessType(agent.adapterType, config);
            setAdapterType(restoredHarness);
            setModel(typeof config.model === "string" ? config.model : "");
            setRunner(restoredHarness !== "antigravity_runtime" && isOnboardingAdapterType(restoredHarness)
              ? agent.adapterType === "fructa_runner" ? "fructa" : "legacy" : "auto");
            const binding = agent.runtimeConfig?.aiConnection as AiConnectionBinding | undefined;
            if (binding) setCredentialMode(binding.method === "api_key" ? "api" : "subscription");
            else if ((config.env as Record<string, unknown> | undefined)?.[apiKeyEnvKeyFor(restoredHarness)]) setCredentialMode("api");
            else if ((config.env as Record<string, unknown> | undefined)?.[CLAUDE_OAUTH_TOKEN_ENV_KEY]
              || (config.env as Record<string, unknown> | undefined)?.CODEX_HOME) setCredentialMode("subscription");
          }
        }
      } else setCreatedAgentId(agent.id);
      setSetupPrepared(true);
      void queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
    }).catch(cause => {
      if (!stillTheSameCompany(companyId)) return;
      setSetupError(true);
      setError(cause instanceof Error ? cause.message : "Could not create agent setup.");
    }).finally(() => {
      preparingSetup.current.delete(companyId);
      setSetupAttempt(attempt => attempt + 1);
    });
  }, [step, createdCompanyId, agentName, adapterRegistryLoaded, sourceSelected, setupNameConflict, runnerDiscoveryReady, createdAgentId, setupPrepared, setupAttempt, mobileDesktopHandoffAvailable]);

  const connectProgress = sourceSelected && !setupPrepared && !createdAgentId && !setupError
    ? "Creating your agent…"
    : adapterEnvLoading
      ? "Testing connection…"
      : loading
        ? "Connecting…"
        : null;
  const showAdvancedSetup =
    sourceSelected &&
    !connectProgress &&
    credentialMode === "api" &&
    Boolean(createdCompanyId) &&
    (adapterType === "codex_local" || adapterType === "claude_local");

  // Snap a saved/default adapter that this instance disabled to the first visible onboarding option.
  useEffect(() => {
    if (!adapterRegistryLoaded) return;
    const visible = recommendedAdapters.filter((a) => !a.comingSoon);
    if (visible.length === 0) {
      if (!isOnboardingAdapterType(adapterType)) {
        setAdapterType("claude_local");
        setModel("");
        setSourcePicked(false);
      }
      return;
    }
    if (visible.some((a) => a.type === adapterType)) return;
    setAdapterType(visible[0].type);
    setSourcePicked(false);
    setModel("");
  }, [adapterRegistryLoaded, recommendedAdapters, adapterType]);

  // Throw the cached probe away whenever an input to buildAdapterConfig changes.
  useEffect(() => {
    if (step !== 4) return;
    if (adapterEnvResult !== null) setAdapterEnvResult(null);
    adapterEnvResultAppliedStoredLoginRef.current = false;
    if (adapterEnvError !== null && adapterEnvErrorSelectionRef.current !== adapterSetupSelectionRef.current) {
      setAdapterEnvError(null);
    }
  }, [
    step, adapterType, runner, model, credentialMode, createdCompanyId,
    gatewayConnection, resolvedLoginEnvironmentId,
    runner === "auto" ? runnerDiscovery.data?.find(item => item.type === adapterType)?.defaultRunner : undefined,
  ]);

  // Leaving step 4 puts the provider row back to a question.
  useEffect(() => {
    if (step === 4) return;
    setOpenedClaudeSessionId(null);
    setConnectPhase("idle");
    setSourcePicked(false);
    setCredentialMode("subscription");
    connectedProviderRef.current = null;
  }, [step]);

  const hasAnthropicApiKeyOverrideCheck =
    adapterEnvResult?.checks.some(
      (check) =>
        check.code === "claude_anthropic_api_key_overrides_subscription"
    ) ?? false;
  const shouldSuggestUnsetAnthropicApiKey =
    adapterType === "claude_local" &&
    adapterEnvResult?.status === "fail" &&
    hasAnthropicApiKeyOverrideCheck;

  function reset() {
    onboardingDraftStorage.clear();
    setIsExiting(false);
    setStep(1);
    setLoading(false);
    setError(null);
    setCompanyName("");
    setAgentName("");
    setAgentAppearance(randomAgentAppearance());
    setAgentRole(DEFAULT_AGENT_ROLE);
    setAdapterType("claude_local");
    setRunner("auto");
    setModel("");
    setCredentialMode("subscription");
    setConnectPhase("idle");
    setSourcePicked(false);
    setSelectedManagedHarnessKey(null);
    connectedProviderRef.current = null;
    setGatewayConnection(undefined);
    setAdapterEnvResult(null);
    adapterEnvResultAppliedStoredLoginRef.current = false;
    setAdapterEnvError(null);
    setAdapterEnvLoading(false);
    setForceUnsetAnthropicApiKey(false);
    setUnsetAnthropicLoading(false);
    setCreatedCompanyId(null);
    setCreatedCompanyPrefix(null);
    setCreatedAgentId(null);
    setSetupAgentId(null);
    setSetupPrepared(false);
    setSetupError(false);
  }

  function navigateToStep(nextStep: Step, via: "back_button" | "step_indicator") {
    const fromStep = onboardingAnalyticsStepFor(step);
    const toStep = onboardingAnalyticsStepFor(nextStep);
    if (fromStep && toStep && fromStep !== toStep) {
      captureOnboardingStepNavigated({
        fromStep,
        toStep,
        direction: nextStep < step ? "back" : "jump",
        via,
        companyId: createdCompanyId,
      });
    }
    setStep(nextStep);
  }

  function handleClose() {
    onboardingAnalytics.dismissed(step);
    reset();
    closeOnboarding();
    // On the /onboarding route the wizard is also kept open by the route
    // itself, so closing the dialog must mark the route dismissed — otherwise
    // effectiveOnboardingOpen stays true and the wizard re-renders instead of
    // handing off to the launcher card (PAP-52).
    setRouteDismissed(true);
  }

  /**
   * Whether the company an async handler started for is still the one in hand.
   *
   * A route change can switch companies while a request is in flight, and the
   * switch clears the created resource ids so the new company starts clean. A
   * write that lands afterwards would put them back, and hand that company the
   * previous one's goal, project, issue or agent — which is exactly what the
   * clearing exists to prevent.
   *
   * Every async write below asks this before it attributes anything. It never
   * cancels the server work, which is done and correct either way; it declines
   * only to record it against a company it does not belong to.
   */
  function stillTheSameCompany(companyIdAtStart: string | null) {
    return createdCompanyIdRef.current === companyIdAtStart;
  }

  /**
   * Whether a just-created company can still be committed to this wizard.
   *
   * Company-list refreshes can make the surrounding app adopt the POST result
   * before the continuation runs. That is the same successful transition, not
   * a takeover. A different id still means navigation moved the wizard to a
   * different organization while the request was in flight.
   */
  function canCommitCreatedCompany(
    companyIdAtStart: string | null,
    returnedCompanyId: string,
  ) {
    const companyIdNow = createdCompanyIdRef.current;
    if (companyIdNow === companyIdAtStart || companyIdNow === returnedCompanyId) {
      return true;
    }
    setError("Organization created, but onboarding switched to another organization.");
    return false;
  }

  const chatPreparation = useRef<{ key: string; issue: ReturnType<typeof agentChatsApi.startOnboarding>; warming: boolean } | undefined>(undefined);
  const prepareChat = useCallback((companyId: string, agentId: string) => {
    const key = `${companyId}:${agentId}`;
    const current = chatPreparation.current;
    if (current?.key === key) return current;
    const preparation = { key, issue: agentChatsApi.startOnboarding(companyId, agentId), warming: false };
    chatPreparation.current = preparation;
    void preparation.issue.catch(() => {
      if (chatPreparation.current === preparation) chatPreparation.current = undefined;
    });
    return preparation;
  }, []);

  useEffect(() => {
    if (!effectiveOnboardingOpen || step !== 5 || !createdCompanyId || !createdAgentId) return;
    const preparation = prepareChat(createdCompanyId, createdAgentId);
    if (preparation.warming) return;
    preparation.warming = true;
    void preparation.issue.then(() => agentChatsApi.greet(createdCompanyId, createdAgentId))
      .catch(() => {
      });
  }, [effectiveOnboardingOpen, step, createdCompanyId, createdAgentId, prepareChat]);

  async function handleLaunchToChat() {
    if (!createdCompanyId || !createdAgentId) {
      setError(INCOMPLETE_ONBOARDING_STATE_MESSAGE);
      return;
    }
    setLoading(true);
    setError(null);
    const launchAdapterType = connectAnalyticsOverride?.adapterType ?? adapterType;
    const launchProvider = connectAnalyticsOverride?.provider ?? (managedProvider ?? adapterType);
    const launchOutcome =
      connectAnalyticsOverride?.outcome ?? (credentialMode === "api" ? "api_key" : "subscription");
    captureOnboardingLaunchClicked({
      companyId: createdCompanyId,
      adapterType: launchAdapterType,
      provider: launchProvider,
      outcome: launchOutcome,
    });
    captureOnboardingStepCompleted("review", undefined, { companyId: createdCompanyId });
    try {
      await prepareChat(createdCompanyId, createdAgentId).issue;
      captureOnboardingStepCompleted("launch", "succeeded", {
        companyId: createdCompanyId,
        adapterType: launchAdapterType,
        provider: launchProvider,
      });
      if (!stillTheSameCompany(createdCompanyId)) return;
      onboardingAnalytics.finished();
      const agentId = createdAgentId;
      // Route sync preserves this explicit destination over page memory.
      await leaveOnboardingToChat(createdCompanyId, agentId, createdCompanyPrefix);
    } catch (err) {
      captureOnboardingStepCompleted("launch", "failed", { companyId: createdCompanyId });
      captureOnboardingStepFailed({
        step: "launch",
        reason: "launch_failed",
        companyId: createdCompanyId,
        adapterType: launchAdapterType,
        provider: launchProvider,
      });
      setError(err instanceof Error ? err.message : "Failed to open your chat. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function buildAdapterConfig(setupRunner?: AgentRunner, existingAgent?: Agent, bindingOverride?: AiConnectionBinding): Record<string, unknown> {
    const adapter = getUIAdapter(requestAdapterType);
    const savedAgent = existingAgent ?? restoredSetup;
    const savedConfig = savedAgent?.companyId === createdCompanyId
      && agentHarnessType(savedAgent.adapterType, savedAgent.adapterConfig) === agentHarnessType(adapterType)
      ? savedAgent.adapterConfig : {};
    const activeConnection = connectedProviderRef.current;
    const activeBinding = bindingOverride ?? managedBindingForStep();
    const antigravityModel = isAntigravity
      ? (model.trim()
        || antigravityCandidate?.model
        || (credentialMode === "api"
          ? (localLoginHealth.data?.onboardingModels?.antigravity_runtime?.[0]
            ?? ANTIGRAVITY_GENERATED_MODEL_CATALOG.apiKey.defaultModelId)
          : ""))
      : "";
    const builtConfig: Record<string, unknown> = isAntigravity
      ? {
          provider: "acpx",
          acpxAgent: "antigravity",
          acpxPermissionMode: "approve-all",
          lifecycleMode: "per_turn",
          ...(antigravityModel ? { model: antigravityModel } : {}),
        }
      : adapter.buildAdapterConfig({
          ...defaultCreateValues,
          adapterType: requestAdapterType,
          runner,
          resolvedRunner: setupRunner ?? resolvedRunner,
          model,
          dangerouslySkipPermissions: adapterType === "claude_local" || adapterType === "opencode_local",
          dangerouslyBypassSandbox:
            adapterType === "codex_local"
              ? runner === "legacy" && DEFAULT_CODEX_LOCAL_BYPASS_APPROVALS_AND_SANDBOX
              : defaultCreateValues.dangerouslyBypassSandbox,
        });
    if (!isAntigravity && activeSourceAuth?.adapterConfig) {
      Object.assign(builtConfig, activeSourceAuth.adapterConfig);
    }
    if (selectedModelSourceId === "opencode" && opencodeConsoleKey.trim()) {
      builtConfig.env = {
        ...(isEnvRecord(builtConfig.env) ? builtConfig.env : {}),
        OPENCODE_API_KEY: { type: "plain", value: opencodeConsoleKey.trim() },
      };
    }
    if (selectedModelSourceId === "local" && localBaseUrl.trim() && model.trim()) {
      const localModel = model.trim();
      const localProvider = "local";
      builtConfig.model = `${localProvider}/${localModel}`;
      builtConfig.helloProbeTimeoutSec = 30;
      builtConfig.env = {
        ...(isEnvRecord(builtConfig.env) ? builtConfig.env : {}),
        OPENCODE_DISABLE_MODELS_FETCH: { type: "plain", value: "true" },
        OPENCODE_DISABLE_DEFAULT_PLUGINS: { type: "plain", value: "true" },
        FRUCTA_OPENCODE_PROVIDERS: {
          type: "plain",
          value: JSON.stringify({
            [localProvider]: {
              npm: "@ai-sdk/openai-compatible",
              name: "Local",
              options: { baseURL: localBaseUrl.trim() },
              models: { [localModel]: { name: localModel } },
            },
          }),
        },
      };
    }
    if (adapterType === "opencode_local" && builtConfig.helloProbeTimeoutSec === undefined) {
      builtConfig.helloProbeTimeoutSec = selectedModelSourceId === "local" ? 30 : 15;
    }
    const savedEnv = { ...((savedConfig.env as Record<string, unknown>) ?? {}) };
    if (adapterType === "codex_local" && (existingAgent || activeBinding)) {
      if (credentialMode === "api" || activeBinding) delete savedEnv.CODEX_HOME;
      if (credentialMode === "subscription" || activeBinding) delete savedEnv.OPENAI_API_KEY;
    }
    if (adapterType === "claude_local") {
      if (credentialMode === "api" || activeBinding) delete savedEnv[CLAUDE_OAUTH_TOKEN_ENV_KEY];
      if (credentialMode === "subscription" || activeBinding) {
        delete savedEnv.ANTHROPIC_API_KEY;
        delete savedEnv.ANTHROPIC_AUTH_TOKEN;
      }
    }
    if (isAntigravity) {
      if (credentialMode === "api" || activeBinding) delete savedEnv.GEMINI_HOME;
      if (credentialMode === "subscription" || activeBinding) delete savedEnv.GEMINI_API_KEY;
    }
    const connectionEnv = activeConnection?.env && Object.keys(activeConnection.env).length > 0 ? activeConnection.env : undefined;
    const config = { ...savedConfig, ...builtConfig,
      ...((savedConfig.env || builtConfig.env || connectionEnv)
        ? { env: { ...savedEnv, ...((builtConfig.env as object) ?? {}), ...(connectionEnv ?? {}) } }
        : {}) };
    if (adapterType === "claude_local" && forceUnsetAnthropicApiKey) {
      const env =
        typeof config.env === "object" &&
        config.env !== null &&
        !Array.isArray(config.env)
          ? { ...(config.env as Record<string, unknown>) }
          : {};
      env.ANTHROPIC_API_KEY = { type: "plain", value: "" };
      config.env = env;
    }
    return config;
  }

  function buildSetupRuntimeConfig(existingAgent?: Agent, bindingOverride?: AiConnectionBinding) {
    const savedAgent = existingAgent ?? restoredSetup;
    const runtimeConfig = buildOnboardingAgentRuntimeConfig(
      savedAgent?.companyId === createdCompanyId ? savedAgent.runtimeConfig : {},
      { preserveExisting: Boolean(existingAgent) },
    );
    const binding = bindingOverride ?? managedBindingForStep();
    return { ...runtimeConfig, ...(binding ? { aiConnection: binding } : {}) };
  }

  const setupSnapshot = (step === 3 || step === 4) && setupPrepared && setupAgentId && !createdAgentId && !loading
    ? JSON.stringify({ name: agentName.trim() || AGENT_ROLE_LABELS[agentRole], appearance: agentAppearance,
      ...(sourceSelected && (activeManagedHarness || runnerDiscoveryReady)
        ? activeManagedHarness
          ? {
              adapterType: activeManagedHarness.baseHarness,
              runner: "auto",
              adapterConfig: buildManagedAiHarnessAdapterConfig(activeManagedHarness),
              defaultEnvironmentId: resolvedLoginEnvironmentId,
              runtimeConfig: buildSetupRuntimeConfig(undefined, managedAiHarnessBinding(activeManagedHarness)),
              metadata: { ...restoredSetup?.metadata, setupAdapterPending: false },
            }
          : {
              adapterType: requestAdapterType, ...(isAntigravity ? {} : { runner }),
              adapterConfig: buildAdapterConfig(),
              defaultEnvironmentId: resolvedLoginEnvironmentId, runtimeConfig: buildSetupRuntimeConfig(),
              metadata: { ...restoredSetup?.metadata, setupAdapterPending: false },
            }
        : {}),
    })
    : null;
  useEffect(() => {
    if (!setupSnapshot || !setupAgentId || !createdCompanyId) return;
    const companyId = createdCompanyId;
    const id = setupAgentId;
    const save = () => {
      setupSave.current = setupSave.current.catch(() => {}).then(async () => {
        if (!stillTheSameCompany(companyId) || hiringAgentRef.current !== null) return;
        const saved = await agentsApi.update(id, JSON.parse(setupSnapshot), companyId);
        if (!stillTheSameCompany(companyId)) return;
        await queryClient.cancelQueries({ queryKey: queryKeys.agents.detail(id) });
        queryClient.setQueryData(queryKeys.agents.detail(id), saved);
      });
      void setupSave.current.catch(cause => {
        if (stillTheSameCompany(companyId)) setError(cause instanceof Error ? cause.message : "Could not save agent setup.");
      });
    };
    if (step !== 3) { save(); return; }
    const timer = setTimeout(save, 400);
    return () => clearTimeout(timer);
  }, [setupSnapshot, setupAgentId, createdCompanyId, step]);

  async function runAdapterEnvironmentTest(
    adapterConfigOverride?: Record<string, unknown>,
    appliedStoredClaudeLoginBinding = false,
    isCurrent = () => true,
    onQualifiedConfig?: (config: Record<string, unknown>, adapters: AdapterInfo[], environmentId: string | null) => void,
    existingAgent?: Agent,
    onTestedConfig?: (config: Record<string, unknown>) => void,
  ): Promise<AdapterEnvironmentTestResult | null> {
    if (!runnerDiscoveryReady) return null;
    if (!createdCompanyId) {
      setAdapterEnvError(
        "Create or select an organization before testing adapter environment."
      );
      return null;
    }
    const selection = adapterSetupSelectionRef.current;
    const savedAgent = existingAgent ?? restoredSetup;
    const testRunner = existingAgent && runner === "auto" && agentHarnessType(existingAgent.adapterType, existingAgent.adapterConfig) === adapterType
      ? agentRunner(existingAgent.adapterType) : runner;
    const selectionIsCurrent = () => isCurrent() && adapterSetupSelectionRef.current === selection;
    adapterEnvErrorSelectionRef.current = null;
    setAdapterEnvLoading(true);
    setAdapterEnvError(null);
    try {
      return await runOnboardingConnectionTest(async signal => {
        const testIsCurrent = () => selectionIsCurrent() && !signal.aborted;
        let environmentList: Environment[];
        let settings: InstanceSettings;
        let managedSandboxOnly: boolean;
        try {
          const [list, generalSettings, experimentalSettings] = await Promise.all([
            queryClient.ensureQueryData(companyEnvironmentsQuery(createdCompanyId)),
            queryClient.ensureQueryData({
              queryKey: queryKeys.instance.settings,
              queryFn: () => instanceSettingsApi.get(),
            }),
            queryClient.ensureQueryData({
              queryKey: queryKeys.instance.experimentalSettings,
              queryFn: () => instanceSettingsApi.getExperimental(),
            }),
          ]);
          environmentList = list;
          settings = generalSettings;
          managedSandboxOnly = experimentalSettings?.enableManagedSandboxOnly === true;
        } catch {
          if (!testIsCurrent()) return null;
          captureOnboardingStepFailed({
            step: "connect_model",
            reason: "environment_test_failed",
            provider: managedProvider ?? adapterType,
            method: credentialMode === "api" ? "api_key" : "subscription",
          });
          setAdapterEnvError(
            "Could not load environment settings to determine which environment to test in. Retry the test.",
          );
          return null;
        }
        // Mirror the server run-time resolution, including the managed-sandbox-only
        // redirect: when the resolution lands on the local environment and the
        // policy is on, probe the managed sandbox the real run uses instead. The
        // resolver throws when no managed sandbox is available, which the outer
        // catch surfaces as a fail-closed error rather than a local host probe.
        const environmentId = resolveAdapterTestEnvironmentId({
          agentDefaultEnvironmentId: savedAgent?.companyId === createdCompanyId ? savedAgent.defaultEnvironmentId : null,
          instanceDefaultEnvironmentId: settings?.defaultEnvironmentId ?? null,
          localDefaultEnvironmentId: resolveLocalDefaultEnvironmentId(environmentList),
          managedSandboxOnly,
          managedSandboxEnvironmentId: resolveManagedSandboxEnvironmentId(environmentList),
          // The policy hides the local environment, so an instance default that
          // still points at the hidden local row names no visible environment.
          // Pass the visible ids so the resolver redirects that stale local
          // default to the managed sandbox instead of sending the hidden local id.
          visibleEnvironmentIds: environmentList.map((environment) => environment.id),
        });
        if (!testIsCurrent()) return null;
        const selectedEnvironment = environmentList.find(environment => environment.id === environmentId);
        const selectedConfig = selectedEnvironment?.config;
        if (!createdAgentId && adapterType === "codex_local" && runner === "auto"
          && selectedEnvironment?.driver === "sandbox" && typeof selectedConfig?.image === "string"
          && /^[^\s@]+@sha256:[a-f0-9]{64}$/.test(selectedConfig.image)
          && !selectedConfig.snapshot && !selectedConfig.template && !selectedConfig.templateRef) {
          const availabilityKey = queryKeys.adapters.availability(createdCompanyId, environmentId);
          const adapters = await queryClient.fetchQuery({ queryKey: availabilityKey, staleTime: 0,
            queryFn: () => adaptersApi.list({ companyId: createdCompanyId, environmentId }, { signal }) });
          if (!testIsCurrent()) return null;
          const codex = adapters.find(adapter => adapter.type === "codex_local");
          const native = adapters.find(adapter => adapter.type === "fructa_runner");
          if (!codex || (codex.defaultRunner !== "fructa" && codex.defaultRunner !== "legacy")
            || !codex.supportedRunners?.includes(codex.defaultRunner)) {
            throw new Error("Could not confirm Codex runner availability for this environment. Retry setup.");
          }
          if (codex.defaultRunner !== "fructa" && !codex?.disabled && !codex?.overriddenBuiltin
            && !native?.disabled && !native?.overriddenBuiltin) {
            const probe = await environmentsApi.probe(environmentId!, createdCompanyId, { signal });
            if (!testIsCurrent()) return null;
            if (probe.ok !== true || probe.details?.platformQualificationRecorded !== true
              || typeof probe.details.leaseId !== "string" || !probe.details.leaseId) {
              throw new Error(typeof probe.details?.platformQualificationDiagnostic === "string"
                ? probe.details.platformQualificationDiagnostic
                : probe.summary || "The environment's platform qualification could not be confirmed. Retry the connection probe.");
            }
            const refreshed = await queryClient.fetchQuery({ queryKey: availabilityKey, staleTime: 0,
              queryFn: () => adaptersApi.list({ companyId: createdCompanyId, environmentId }, { signal }) });
            if (!testIsCurrent()) return null;
            const refreshedCodex = refreshed.find(adapter => adapter.type === "codex_local");
            const defaultRunner = refreshedCodex?.defaultRunner;
            if ((defaultRunner !== "fructa" && defaultRunner !== "legacy")
              || !refreshedCodex?.supportedRunners?.includes(defaultRunner)) {
              throw new Error("Could not confirm the environment's default runner. Retry setup.");
            }
          }
        }
        if (!testIsCurrent()) return null;
        const selection = { adapterType, runner, savedAgentId: createdAgentId,
          environment: environmentList.find(environment => environment.id === environmentId) };
        const qualified = await qualifyClaudeSetup({ ...selection,
          readAdapters: () => adaptersApi.list({ companyId: createdCompanyId, environmentId }, { signal }),
          probeEnvironment: () => environmentsApi.probe(environmentId!, createdCompanyId, { signal }),
          isCurrent: testIsCurrent,
        });
        if (!testIsCurrent() || (needsClaudeSetupQualification(selection) && !qualified)) return null;
        let testedConfig = adapterConfigOverride ?? buildAdapterConfig();
        if (qualified) {
          testedConfig = buildAdapterConfig(qualified.runner);
          if (appliedStoredClaudeLoginBinding) testedConfig.env = {
            ...(isEnvRecord(testedConfig.env) ? testedConfig.env : {}), ...buildFixedClaudeOAuthBinding(),
          };
          onQualifiedConfig?.(testedConfig, qualified.adapters, environmentId);
        }
        if (isAntigravity) {
          const explicitAntigravityModel = typeof testedConfig.model === "string" && testedConfig.model.trim()
            && !["auto", "default"].includes(testedConfig.model.trim().toLowerCase())
            ? testedConfig.model.trim()
            : "";
          let resolvedAntigravityModel = explicitAntigravityModel;
          if (!resolvedAntigravityModel) {
            const preferredCandidates = localLoginHealth.data?.onboardingModels?.antigravity_runtime ?? [];
            const binding = managedBindingForStep();
            if (credentialMode === "subscription" && binding) {
              const discovered = await agentsApi.adapterModels(createdCompanyId, "fructa_runner", {
                provider: "acpx",
                acpxAgent: "antigravity",
                aiConnection: binding,
                environmentId,
                agentId: savedAgent?.companyId === createdCompanyId && savedAgent.pauseReason !== "setup" ? savedAgent.id : undefined,
              });
              if (!testIsCurrent()) return null;
              const preferred = preferredCandidates.find((candidate) => discovered.some((entry) => entry.id === candidate));
              resolvedAntigravityModel = preferred ?? discovered[0]?.id ?? antigravityCandidate?.model ?? "";
              if (!resolvedAntigravityModel) {
                throw new Error("No Google Antigravity models are available for this Google account.");
              }
            } else {
              resolvedAntigravityModel = preferredCandidates[0]
                ?? antigravityCandidate?.model
                ?? ANTIGRAVITY_GENERATED_MODEL_CATALOG.apiKey.defaultModelId;
            }
          }
          testedConfig = { ...testedConfig, model: resolvedAntigravityModel };
        }
        const automaticSubscription = credentialMode === "subscription"
          && isOnboardingAdapterType(adapterType);
        const tested = await selectOnboardingModel({
          explicitModel: automaticSubscription && !createdAgentId ? undefined
            : typeof testedConfig.model === "string" ? testedConfig.model : undefined,
          candidates: automaticSubscription ? localLoginHealth.data?.onboardingModels?.[adapterType] : undefined,
          signal, isCurrent: testIsCurrent,
          probe: async selectedModel => {
            const config = selectedModel ? { ...testedConfig, model: selectedModel } : testedConfig;
            const result = await agentsApi.testEnvironment(createdCompanyId, requestAdapterType, {
              adapterConfig: config,
              ...(savedAgent?.companyId === createdCompanyId ? { agentId: savedAgent.id } : {}),
              ...(["codex_local", "claude_local"].includes(adapterType) && testRunner !== "auto" ? { runner: testRunner } : {}),
              ...(managedBindingForStep() ? { aiConnection: managedBindingForStep() } : {}), environmentId,
            }, { signal });
            return result;
          },
        });
        if (!tested || !testIsCurrent()) return null;
        const result = tested.result;
        if (tested.model) testedConfig = { ...testedConfig, model: tested.model };
        if (!blocksAgentCreate(result)) onTestedConfig?.(testedConfig);
        if (!testIsCurrent()) return null;
        if (blocksAgentCreate(result)) {
          captureOnboardingStepFailed({
            step: "connect_model",
            reason: "environment_test_failed",
            provider: managedProvider ?? adapterType,
            method: credentialMode === "api" ? "api_key" : "subscription",
          });
        }
        setAdapterEnvResult(result);
        adapterEnvResultAppliedStoredLoginRef.current = appliedStoredClaudeLoginBinding;
        return result;
      }, { hintUrl: selectedModelSourceId === "local" ? localBaseUrl : null });
    } catch (err) {
      if (!selectionIsCurrent()) return null;
      captureOnboardingStepFailed({
        step: "connect_model",
        reason: "environment_test_failed",
        provider: managedProvider ?? adapterType,
        method: credentialMode === "api" ? "api_key" : "subscription",
      });
      adapterEnvErrorSelectionRef.current = selection || null;
      setAdapterEnvError(
        err instanceof Error ? err.message : "Adapter environment test failed"
      );
      return null;
    } finally {
      if (isCurrent()) setAdapterEnvLoading(false);
    }
  }

  // Step 1 → 3 ("Name your organization"): create the organization, then go
  // straight to the first agent. There is no mission step between them anymore.
  //
  // No goal is written here: the mission is collected later, in the chat with
  // the first agent, so writing an empty one now would only give the
  // organization a goal it did not choose.
  async function handleCreateCompany() {
    if (createdCompanyId) {
      setStep(3);
      return;
    }
    if (creatingCompanyRef.current) return;
    creatingCompanyRef.current = true;
    setLoading(true);
    setError(null);
    const companyIdAtStart = createdCompanyIdRef.current;
    try {
      const company = await companiesApi.create({ name: companyName.trim() });
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
      // Nothing was in hand when this started, so "unchanged" means still
      // nothing. A route that supplied a company while the request was open has
      // taken over the wizard, and adopting the company just created would
      // fight it — and would leave the customer on a company they never
      // navigated to.
      if (!canCommitCreatedCompany(companyIdAtStart, company.id)) return;
      setCreatedCompanyId(company.id);
      // Keep the mirror current rather than waiting for the next render:
      // anything downstream that asks `stillTheSameCompany` in this tick would
      // otherwise be told no.
      createdCompanyIdRef.current = company.id;
      setCreatedCompanyPrefix(company.issuePrefix);
      setSelectedCompanyId(company.id);
      setStep(3);
      if (
        isOnboardingPath(location.pathname) &&
        companyPrefixFromOnboardingPath(location.pathname) === undefined &&
        company.issuePrefix
      ) {
        navigate(`/${company.issuePrefix}/onboarding`, { replace: true });
      }
    } catch (err) {
      captureOnboardingStepFailed({
        step: "name_org",
        reason: "company_create_failed",
      });
      setError(err instanceof Error ? err.message : "Failed to create organization");
    } finally {
      creatingCompanyRef.current = false;
      setLoading(false);
    }
  }


  function handleSkipWithoutModel() {
    // Capture before reset(): reset clears the created company and its prefix.
    const companyId = createdCompanyId;
    const targetPrefix = createdCompanyPrefix?.trim();
    if (companyId) {
      claimOnboardingOffer(companyId);
      // route_sync: selecting the new organization must not let the company
      // page memory restore that organization's home (Tasks) over the dashboard.
      setSelectedCompanyId(companyId, { source: "route_sync" });
    }
    // Clear the wizard's in-memory state as well as the stored draft, so the
    // next "Create organization" run starts fresh instead of reusing this one.
    reset();
    closeOnboarding();
    // On the /onboarding route the route itself keeps the wizard open.
    setRouteDismissed(true);
    navigate(targetPrefix ? `/${targetPrefix}/dashboard` : "/dashboard", { replace: true });
  }

  // Step 4 → 5 ("Give it a heartbeat"): verify the connected credential, hire the
  // lead agent + seed its instructions, then advance to Review.
  async function handleGiveHeartbeat(incomingConnection?: ProviderConnection) {
    if (!createdCompanyId) return;
    if (!setupPrepared && !createdAgentId) {
      if (!setupError) setError("Your agent setup is still preparing. Try again in a moment.");
      return;
    }
    if (incomingConnection) connectedProviderRef.current = incomingConnection;
    if (!connectionModelReady) {
      setError("Choose a model for this gateway connection before connecting your agent.");
      return;
    }
    if (createdAgentId && connectedSelectionRef.current?.selection === connectionSelection) {
      setStep(5);
      return;
    }
    if (!runnerDiscoveryReady) {
      setError("Runner availability is still loading. Try again in a moment.");
      return;
    }
    if (hiringAgentRef.current !== null) return;
    const attempt = ++connectAttemptRef.current;
    const guardClaudeSetup = adapterType === "claude_local" && runner === "auto";
    const setupSelection = claudeSetupSelectionRef.current;
    activeClaudeQualification.current = guardClaudeSetup ? { attempt, selection: setupSelection } : null;
    const isCurrent = () => connectAttemptRef.current === attempt && stillTheSameCompany(createdCompanyId)
      && runnerSelectionRef.current === runnerSelectionKey
      && (!guardClaudeSetup || claudeSetupSelectionRef.current === setupSelection);
    hiringAgentRef.current = attempt;
    setLoading(true);
    setError(null);
    let qualifiedDiscovery: { adapters: AdapterInfo[]; environmentId: string | null } | undefined;
    try {
      const managedBinding = managedBindingForStep(incomingConnection);
      const existingAgent = createdAgentId ? await agentsApi.get(createdAgentId, createdCompanyId) : undefined;
      if (!isCurrent()) return;
      const existingRunner = existingAgent && runner === "auto" && agentHarnessType(existingAgent.adapterType, existingAgent.adapterConfig) === adapterType
        ? agentRunner(existingAgent.adapterType) : undefined;
      const baseAdapterConfig = buildAdapterConfig(existingRunner, existingAgent, managedBinding);
      let storedClaudeLogin: ClaudeOAuthTokenStatusResponse | null = null;
      if (
        !managedBinding && adapterType === "claude_local" &&
        !adapterConfigHasAnthropicApiKey(baseAdapterConfig)
      ) {
        try {
          storedClaudeLogin = await agentsApi.getClaudeOAuthTokenStatus(createdCompanyId);
        } catch (err) {
          if (!(err instanceof ApiError) || err.status !== 404) throw err;
          storedClaudeLogin = null;
        }
        if (!isCurrent()) return;
      }
      const shouldApplyStoredClaudeLogin = storedClaudeLogin !== null;
      let hireAdapterConfig = shouldApplyStoredClaudeLogin
        ? {
            ...baseAdapterConfig,
            env: {
              ...(isEnvRecord(baseAdapterConfig.env) ? baseAdapterConfig.env : {}),
              ...buildFixedClaudeOAuthBinding(),
            },
          }
        : baseAdapterConfig;

      const cachedUsable =
        credentialMode !== "subscription" &&
        (!isAntigravity || Boolean(hireAdapterConfig.model)) &&
        !needsClaudeSetupQualification({ adapterType, runner, savedAgentId: createdAgentId, environment: resolvedLoginEnvironment }) &&
        adapterEnvResult &&
        adapterEnvResultAppliedStoredLoginRef.current === shouldApplyStoredClaudeLogin &&
        !blocksAgentCreate(adapterEnvResult)
          ? adapterEnvResult
          : null;
      const result =
        cachedUsable ??
        (await runAdapterEnvironmentTest(hireAdapterConfig, shouldApplyStoredClaudeLogin, isCurrent,
          (config, adapters, environmentId) => { hireAdapterConfig = config; qualifiedDiscovery = { adapters, environmentId }; }, existingAgent, config => { hireAdapterConfig = config; }));
      if (!result || !isCurrent()) return;
      if (blocksAgentCreate(result)) {
        const nativeConnectionError = ["codex_local", "claude_local", "antigravity_runtime"].includes(adapterType) && result.adapterType === "fructa_runner"
          ? result.checks.find(check => check.level === "error")?.message : undefined;
        setError(
          nativeConnectionError ||           (result.status === "fail"
            ? cloudInstance
              ? "Fructa couldn't finish connecting this agent. Try connecting again."
              : "The environment test failed. Fix the reported checks before you hire this agent."
            : "No working authentication was found. Fix the reported checks before you hire this agent."),
        );
        return;
      }

      if (!agentRole || !isCurrent()) return;

      const hireName = agentName.trim() || AGENT_ROLE_LABELS[agentRole];
      if (createdAgentId && existingAgent) {
        await setupSave.current.catch(() => {});
        if (!isCurrent()) return;
        await agentsApi.update(createdAgentId, {
          adapterType: requestAdapterType,
          adapterConfig: hireAdapterConfig,
          ...(["codex_local", "claude_local"].includes(adapterType) && (runner !== "auto" || existingRunner) ? { runner: existingRunner ?? runner } : {}),
          runtimeConfig: buildSetupRuntimeConfig(existingAgent, managedBinding),
        }, createdCompanyId);
        if (!isCurrent()) return;
        rememberConnectedSelection(createdAgentId);
        void queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(createdCompanyId) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.agents.detail(createdAgentId) });
        setStep(5);
        return;
      }

      const existingAgents = setupAgentId ? null : await agentsApi.list(createdCompanyId).catch(() => null);
      if (!isCurrent()) return;
      const existing = existingAgents?.find(
        (agent) =>
          agent.id !== setupAgentId &&
          agent.name.trim().toLowerCase() === hireName.toLowerCase() &&
          agentHarnessType(agent.adapterType, agent.adapterConfig) === agentHarnessType(adapterType, hireAdapterConfig),
      );
      if (existing) {
        if (!isCurrent()) return;
        setCreatedAgentId(existing.id);
        setAgentAppearance(resolveAgentAppearance(existing.appearance, existing.id));
        queryClient.invalidateQueries({
          queryKey: queryKeys.agents.list(createdCompanyId)
        });
        setStep(5);
        return;
      }

      await setupSave.current.catch(() => {});
      if (!isCurrent()) return;
      const hire = await agentsApi.hire(createdCompanyId, {
        ...(setupAgentId ? { setupAgentId } : {}),
        name: hireName,
        appearance: agentAppearance,
        role: agentRole,
        ...(restoredSetup?.companyId === createdCompanyId ? { reportsTo: restoredSetup.reportsTo } : {}),
        adapterType: requestAdapterType,
        adapterConfig: hireAdapterConfig,
        ...(["codex_local", "claude_local"].includes(adapterType) && runner !== "auto" ? { runner } : {}),
        ...(shouldApplyStoredClaudeLogin ? { applyStoredClaudeLogin: true } : {}),
        onboardingFirstAgent: true,
        ...(restoredSetup?.companyId === createdCompanyId && restoredSetup.defaultEnvironmentId ? { defaultEnvironmentId: resolvedLoginEnvironmentId } : {}),
        runtimeConfig: buildSetupRuntimeConfig(undefined, managedBinding),
      });
      if (!isCurrent()) return;
      if (hire.approval) {
        await approvalsApi.approve(
          hire.approval.id,
          "Approved during onboarding first-agent setup."
        );
        queryClient.invalidateQueries({
          queryKey: queryKeys.approvals.list(createdCompanyId)
        });
      }
      const agent = hire.agent;
      queryClient.invalidateQueries({
        queryKey: queryKeys.agents.list(createdCompanyId)
      });

      if (!isCurrent()) return;
      setCreatedAgentId(agent.id);
      rememberConnectedSelection(agent.id);
      setStep(5);
    } catch (err) {
      if (!isCurrent()) return;
      captureOnboardingStepFailed({
        step: "connect_model",
        reason: "agent_create_failed",
        provider: managedProvider ?? adapterType,
        method: credentialMode === "api" ? "api_key" : "subscription",
      });
      setError(err instanceof Error ? err.message : "Failed to create agent");
    } finally {
      if (hiringAgentRef.current === attempt) hiringAgentRef.current = null;
      if (activeClaudeQualification.current?.attempt === attempt) activeClaudeQualification.current = null;
      if (isCurrent()) {
        if (qualifiedDiscovery) queryClient.setQueryData(
          queryKeys.adapters.availability(createdCompanyId, qualifiedDiscovery.environmentId), qualifiedDiscovery.adapters,
        );
        setLoading(false);
      }
    }
  }

  async function handleConnectManagedHarness(managed: ManagedAiHarnessOption) {
    if (!createdCompanyId || loading) return;
    const companyId = createdCompanyId;
    const attempt = ++connectAttemptRef.current;
    hiringAgentRef.current = attempt;
    const isCurrent = () => stillTheSameCompany(companyId) && connectAttemptRef.current === attempt;
    setLoading(true);
    setError(null);
    const hireName = agentName.trim() || AGENT_ROLE_LABELS[agentRole];
    const managedConfig = buildManagedAiHarnessAdapterConfig(managed);
    const managedBinding = managedAiHarnessBinding(managed);
    try {
      if (createdAgentId) {
        const existingAgent = await agentsApi.get(createdAgentId, companyId);
        if (!isCurrent()) return;
        await agentsApi.update(
          createdAgentId,
          {
            name: hireName,
            appearance: agentAppearance,
            adapterType: managed.baseHarness,
            runner: "auto",
            adapterConfig: managedConfig,
            ...(restoredSetup?.companyId === companyId && restoredSetup.defaultEnvironmentId
              ? { defaultEnvironmentId: resolvedLoginEnvironmentId }
              : {}),
            runtimeConfig: buildSetupRuntimeConfig(existingAgent, managedBinding),
          },
          companyId,
        );
        if (!isCurrent()) return;
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
        setConnectAnalyticsOverride({
          outcome: "api_key",
          adapterType: managed.baseHarness,
          provider: managed.slug,
        });
        setStep(5);
        return;
      }

      await setupSave.current.catch(() => {});
      if (!isCurrent()) return;
      const hire = await agentsApi.hire(companyId, {
        ...(setupAgentId ? { setupAgentId } : {}),
        name: hireName,
        appearance: agentAppearance,
        role: agentRole,
        ...(restoredSetup?.companyId === companyId ? { reportsTo: restoredSetup.reportsTo } : {}),
        adapterType: managed.baseHarness,
        adapterConfig: managedConfig,
        onboardingFirstAgent: true,
        ...(restoredSetup?.companyId === companyId && restoredSetup.defaultEnvironmentId
          ? { defaultEnvironmentId: resolvedLoginEnvironmentId }
          : {}),
        runtimeConfig: buildSetupRuntimeConfig(undefined, managedBinding),
      });
      if (!isCurrent()) return;
      if (hire.approval) {
        await approvalsApi.approve(
          hire.approval.id,
          "Approved during onboarding first-agent setup.",
        );
        queryClient.invalidateQueries({ queryKey: queryKeys.approvals.list(companyId) });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.agents.list(companyId) });
      setCreatedAgentId(hire.agent.id);
      setConnectAnalyticsOverride({
        outcome: "api_key",
        adapterType: managed.baseHarness,
        provider: managed.slug,
      });
      setStep(5);
    } catch (err) {
      if (!isCurrent()) return;
      captureOnboardingStepFailed({
        step: "connect_model",
        reason: "agent_create_failed",
        companyId,
        provider: managed.slug,
        adapterType: managed.baseHarness,
      });
      setError(err instanceof Error ? err.message : "Failed to create agent");
    } finally {
      if (hiringAgentRef.current === attempt) hiringAgentRef.current = null;
      if (isCurrent()) setLoading(false);
    }
  }

  async function handleUnsetAnthropicApiKey() {
    if (!createdCompanyId || unsetAnthropicLoading) return;
    setUnsetAnthropicLoading(true);
    setError(null);
    setAdapterEnvError(null);
    setForceUnsetAnthropicApiKey(true);

    const configWithUnset = (() => {
      const config = buildAdapterConfig();
      const env =
        typeof config.env === "object" &&
        config.env !== null &&
        !Array.isArray(config.env)
          ? { ...(config.env as Record<string, unknown>) }
          : {};
      env.ANTHROPIC_API_KEY = { type: "plain", value: "" };
      config.env = env;
      return config;
    })();

    try {
      if (createdAgentId) {
        await agentsApi.update(
          createdAgentId,
          { adapterConfig: configWithUnset },
          createdCompanyId
        );
        queryClient.invalidateQueries({
          queryKey: queryKeys.agents.list(createdCompanyId)
        });
      }

      const result = await runAdapterEnvironmentTest(configWithUnset);
      if (result?.status === "fail") {
        setError(
          "Retried with ANTHROPIC_API_KEY unset in adapter config, but the environment test is still failing."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to unset ANTHROPIC_API_KEY and retry."
      );
    } finally {
      setUnsetAnthropicLoading(false);
    }
  }

  function advanceFromAgentStep() {
    setCharacterWoken(true);
    if (isFreeInferenceOnboarding) {
      void handleStartWithCloudTrial({ launchToChat: true });
    } else {
      setStep(4);
    }
  }

  function advanceFromKeyboard() {
    // Every button is disabled while a request is in flight. The keyboard has
    // to honour the same rule, or a second Enter re-enters a handler whose
    // guard is a piece of state the first one has not set yet — two
    // organizations for one name, two agents for one hire.
    if (loading) return;
    if (step === 1 && companyName.trim()) {
      captureOnboardingStepSubmitted({ step: "name_org", via: "enter", companyId: createdCompanyId });
      void handleCreateCompany();
    } else if (step === 3 && agentName.trim()) {
      captureOnboardingStepSubmitted({ step: "create_agent", via: "enter", companyId: createdCompanyId });
      advanceFromAgentStep();
    } else if (step === 4 && sourceSelected && agentName.trim() && step4PrimarySubmitRef.current) {
      lastStep4EnterAtRef.current = Date.now();
      captureOnboardingStepSubmitted({ step: "connect_model", via: "enter", companyId: createdCompanyId });
      step4PrimarySubmitRef.current();
    } else if (step === 5) {
      handleLaunchToChat();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    // Something nearer the key already dealt with it. The company-name field
    // handles Enter itself and does not check for a modifier, so Cmd+Enter in
    // that field reaches both handlers — and both would start creating a
    // company. `defaultPrevented` keeps that single press single.
    if (e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;

    // The wizard's custom full-screen shell has no Radix DialogContent, so it
    // owns its own focus loop. Tab and Shift+Tab cycle within the active screen
    // instead of escaping into the app behind it.
    if (e.key === "Tab") {
      const wizard = wizardRef.current;
      if (!wizard) return;
      const focusables = listFocusable(wizard);
      if (focusables.length === 0) {
        e.preventDefault();
        wizard.focus({ preventScroll: true });
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      const focusIsInside = Boolean(active && wizard.contains(active));
      if (e.shiftKey) {
        if (!focusIsInside || active === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (!focusIsInside || active === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }

    if (e.nativeEvent.isComposing) return;

    if (
      step === 4 &&
      !sourceSelected &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      e.key.length === 1 &&
      e.key >= "0" &&
      e.key <= "9" &&
      !target?.closest('input, textarea, select, [contenteditable="true"]')
    ) {
      const option = modelSourceContainer.current?.querySelector<HTMLButtonElement>(
        `[data-source-shortcut="${e.key}"]`,
      );
      if (option && !option.disabled) {
        e.preventDefault();
        option.click();
        return;
      }
    }

    const modifierEnter = e.key === "Enter" && (e.metaKey || e.ctrlKey);
    const plainEnter =
      e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey;
    if (!modifierEnter && !plainEnter) return;

    if (plainEnter) {
      // Native controls (text fields, buttons, radio tiles) own Enter
      // themselves; a plain Enter only advances when focus is on the wizard
      // ground itself.
      const interactive = target?.closest(
        'a[href], button, input, textarea, select, [contenteditable="true"], [role="button"], [role="radio"], [role="menuitem"], [role="option"]',
      );
      if (interactive) return;
    }

    e.preventDefault();
    advanceFromKeyboard();
  }

  // Keyboard-first focus: land on the first control of each screen once its
  // slide has mounted, wait for the new slide rather than focusing an outgoing
  // step during the fade, and follow a provider pick into the opened detail
  // panel so the next Tab continues from there instead of the page top.
  useEffect(() => {
    if (!effectiveOnboardingOpen) return;
    let cancelled = false;
    let frame = 0;
    let attempts = 0;

    const resolveTarget = (): HTMLElement | null => {
      if (step === 1) return document.getElementById("onboarding-company-name");
      if (step === 3) return document.getElementById("onboarding-agent-name");
      if (step === 5) return primaryButtonRef.current;
      if (step === 4) {
        if (sourceSelected) {
          const detail = step4DetailRef.current;
          if (!detail) return null;
          const target = firstNonFooterFocusTarget(detail);
          if (target) return target;
          // Wait briefly for async fields; fall back to the panel itself only
          // after a short grace window so Back never steals entry focus.
          if (attempts < 45) return null;
          detail.setAttribute("tabindex", "-1");
          return detail;
        }
        return wizardRef.current;
      }
      return null;
    };

    const focusWhenReady = () => {
      if (cancelled) return;
      const wizard = wizardRef.current;
      const slideReady = wizard?.querySelector(`[data-onboarding-slide="${step}"]`);
      if (slideReady) {
        const target = resolveTarget();
        if (target) {
          target.focus({ preventScroll: true });
          return;
        }
      }
      if (attempts++ < 90) {
        frame = window.requestAnimationFrame(focusWhenReady);
      }
    };

    if (typeof window.requestAnimationFrame === "function") {
      frame = window.requestAnimationFrame(focusWhenReady);
    } else {
      focusWhenReady();
    }
    return () => {
      cancelled = true;
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [step, sourceSelected, effectiveOnboardingOpen]);

  const isAgentHeroStep = step >= 3 && step <= 5;
  const previousStepForLayoutRef = useRef<Step | null>(null);
  const previousHeaderShownRef = useRef<boolean | null>(null);
  const [contentGroupNode, setContentGroupNode] = useState<HTMLDivElement | null>(null);
  const stepperRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  type GlideState = { naturalTop: number | null; animation: Animation | null };
  const stepperGlideRef = useRef<GlideState>({ naturalTop: null, animation: null });
  const headerGlideRef = useRef<GlideState>({ naturalTop: null, animation: null });
  const contentGlideRef = useRef<GlideState>({ naturalTop: null, animation: null });
  const previousSourceSelectedRef = useRef<boolean | null>(null);

  const glideChrome = useCallback(
    (
      target: HTMLElement | null,
      state: GlideState,
      durationToken = "--onboarding-motion-step-shift",
    ) => {
      if (!target || typeof target.animate !== "function" || typeof window === "undefined") {
        state.naturalTop = null;
        state.animation = null;
        return;
      }
      const priorNatural = state.naturalTop;
      let previousVisual: number | null = null;
      if (priorNatural !== null) {
        let offsetY = 0;
        const transform = window.getComputedStyle(target).transform;
        if (transform && transform !== "none" && typeof DOMMatrixReadOnly !== "undefined") {
          try {
            offsetY = new DOMMatrixReadOnly(transform).m42;
          } catch {
            offsetY = 0;
          }
        }
        previousVisual = priorNatural + offsetY;
      }
      state.animation?.cancel();
      state.animation = null;
      target.style.transform = "";
      const nextNatural = target.getBoundingClientRect().top;
      state.naturalTop = nextNatural;
      if (previousVisual === null) return;
      const duration = motionSeconds(durationToken) * 1000;
      const delta = previousVisual - nextNatural;
      if (duration <= 0 || Math.abs(delta) < 1) return;
      const animation = target.animate(
        [
          { transform: `translateY(${delta}px)` },
          { transform: "translateY(0px)" },
        ],
        { duration, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
      );
      state.animation = animation;
      const clear = () => {
        if (state.animation !== animation) return;
        state.animation = null;
      };
      animation.onfinish = clear;
      animation.oncancel = clear;
    },
    [],
  );

  // Step and header-presence changes apply new layout in one commit, with the
  // outgoing slide pinned out of flow by its presence hook. The persistent
  // chrome is FLIP-glided from its current visual position to the new one.
  useLayoutEffect(() => {
    if (!effectiveOnboardingOpen) {
      previousStepForLayoutRef.current = null;
      previousHeaderShownRef.current = null;
      return;
    }
    const previous = previousStepForLayoutRef.current;
    const wasHeaderShown = previousHeaderShownRef.current;
    previousStepForLayoutRef.current = step;
    previousHeaderShownRef.current = isAgentHeroStep;
    const isFirst = previous === null;
    if (stepperRef.current) {
      if (isFirst) {
        stepperGlideRef.current.animation?.cancel();
        stepperGlideRef.current.animation = null;
        stepperRef.current.style.transform = "";
        stepperGlideRef.current.naturalTop = stepperRef.current.getBoundingClientRect().top;
      } else {
        glideChrome(stepperRef.current, stepperGlideRef.current, "--onboarding-motion-stepper-shift");
      }
    } else {
      stepperGlideRef.current.animation?.cancel();
      stepperGlideRef.current.animation = null;
      stepperGlideRef.current.naturalTop = null;
    }
    if (contentGroupNode) {
      contentGlideRef.current.animation?.cancel();
      contentGlideRef.current.animation = null;
      contentGroupNode.style.transform = "";
      contentGlideRef.current.naturalTop = contentGroupNode.getBoundingClientRect().top;
    }
    if (headerRef.current && isAgentHeroStep) {
      if (isFirst || headerGlideRef.current.naturalTop === null || wasHeaderShown === false) {
        headerGlideRef.current.animation?.cancel();
        headerGlideRef.current.animation = null;
        headerRef.current.style.transform = "";
        headerGlideRef.current.naturalTop = headerRef.current.getBoundingClientRect().top;
      } else {
        glideChrome(headerRef.current, headerGlideRef.current, "--onboarding-motion-header-shift");
      }
    } else {
      headerGlideRef.current.animation?.cancel();
      headerGlideRef.current.animation = null;
      headerGlideRef.current.naturalTop = null;
    }
  }, [step, isAgentHeroStep, effectiveOnboardingOpen, contentGroupNode, glideChrome]);

  useLayoutEffect(() => {
    if (!effectiveOnboardingOpen) {
      previousSourceSelectedRef.current = null;
      contentGlideRef.current.animation?.cancel();
      contentGlideRef.current.animation = null;
      contentGlideRef.current.naturalTop = null;
      return;
    }
    const previous = previousSourceSelectedRef.current;
    previousSourceSelectedRef.current = sourceSelected;
    const target = contentGroupNode;
    if (!target) return;
    if (previous === null) {
      contentGlideRef.current.naturalTop = target.getBoundingClientRect().top;
      return;
    }
    if (previous === sourceSelected) return;
    glideChrome(target, contentGlideRef.current, "--onboarding-motion-source-collapse");
  }, [sourceSelected, effectiveOnboardingOpen, contentGroupNode, glideChrome]);

  useEffect(() => {
    const syncNatural = () => {
      const busy = (state: GlideState) => state.animation?.playState === "running";
      if (busy(stepperGlideRef.current) || busy(headerGlideRef.current) || busy(contentGlideRef.current)) return;
      for (const [target, state] of [
        [stepperRef.current, stepperGlideRef.current],
        [headerRef.current, headerGlideRef.current],
        [contentGroupNode, contentGlideRef.current],
      ] as const) {
        if (!target) {
          state.naturalTop = null;
          continue;
        }
        let offsetY = 0;
        const transform = window.getComputedStyle(target).transform;
        if (transform && transform !== "none" && typeof DOMMatrixReadOnly !== "undefined") {
          try {
            offsetY = new DOMMatrixReadOnly(transform).m42;
          } catch {
            offsetY = 0;
          }
        }
        state.naturalTop = target.getBoundingClientRect().top - offsetY;
      }
    };
    const handleWindowResize = () => {
      for (const [target, state] of [
        [stepperRef.current, stepperGlideRef.current],
        [headerRef.current, headerGlideRef.current],
      ] as const) {
        if (!target) {
          state.naturalTop = null;
          state.animation = null;
          continue;
        }
        state.animation?.cancel();
        state.animation = null;
        target.style.transform = "";
        state.naturalTop = target.getBoundingClientRect().top;
      }
    };
    window.addEventListener("resize", handleWindowResize);
    const group = contentGroupNode;
    const observer =
      group && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(syncNatural)
        : null;
    if (observer && group) observer.observe(group);
    return () => {
      window.removeEventListener("resize", handleWindowResize);
      observer?.disconnect();
    };
  }, [effectiveOnboardingOpen, contentGroupNode]);

  if (!effectiveOnboardingOpen) return null;

  // The arc strip stands in for the full-length bar only when the run began on
  // the arc — the Cloud-first path, where the company already exists and step 1
  // never happens. A run that started at step 1 keeps one continuous count.

  // Back lands on whatever came before this step *for this run*, which is not
  // always `step - 1`. The run goes 1 → 3 (there is no mission step 2 between
  // naming the organization and naming the agent), so the agent step walks
  // back to step 1 rather than to a screen the customer never saw.
  function backStepFrom(current: Step): Step {
    if (current === 3) return 1;
    return (current - 1) as Step;
  }

  const isAgentArcStep = agentArcStepFor(step) !== null;
  /**
   * True when the organization was named in Cloud rather than here.
   *
   * `enableManagedSandboxOnly` is the cloud-tenant shape — the connect step
   * already resolves its login environment through it. A tenant wearing it did
   * not ask for the organization's name, because Cloud did, so the walk the
   * customer is on is four steps and this is the second.
   *
   * A self-hosted run that enters at the agent step is a different case with
   * the same `entryStep`: an existing company that has no agents yet. There was
   * no naming screen before it, so its walk really is three, and it keeps the
   * shorter strip.
   */
  const enteredFromCloud = experimentalSettingsForLogin?.enableManagedSandboxOnly === true;
  const launchStateIncomplete = step === 5 && (!createdCompanyId || !createdAgentId);
  const visibleError = error ?? (launchStateIncomplete ? INCOMPLETE_ONBOARDING_STATE_MESSAGE : null);
  const numberedModelSourceCount = modelSourceTiles.filter(
    (source) => !source.more && source.shortcut !== undefined,
  ).length;

  function renderStepper(activeStep: Step) {
    const arcStep = agentArcStepFor(activeStep);
    const showsArcStepper = arcStep !== null && entryStep >= 3 && !enteredFromCloud;
    return (
      <>
        {!showsArcStepper && (
          <Stepper
            step={isFreeInferenceOnboarding ? (activeStep === 1 ? 1 : 2) : onboardingStepPositionFor(activeStep)}
            total={isFreeInferenceOnboarding ? 2 : ONBOARDING_WIZARD_STEPS.length}
            labels={
              isFreeInferenceOnboarding
                ? (["Name your organization", "Create your first agent"] as const)
                : onboardingStepLabels
            }
            canJumpToStep={(target) => {
              const targetSteps = isFreeInferenceOnboarding ? [1, 3] : ONBOARDING_WIZARD_STEPS;
              return canJumpToOnboardingStep({
                targetStep: targetSteps[target - 1]!,
                currentStep: activeStep,
                entryStep,
              });
            }}
            onJumpToStep={(target) => {
              const targetSteps = isFreeInferenceOnboarding ? [1, 3] : ONBOARDING_WIZARD_STEPS;
              navigateToStep(targetSteps[target - 1]! as Step, "step_indicator");
            }}
          />
        )}

        {showsArcStepper && !isFreeInferenceOnboarding && (
          <Stepper
            step={arcStep!}
            labels={agentArcStepLabels}
            canJumpToStep={(target) =>
              canJumpToOnboardingStep({
                targetStep: AGENT_ARC_WIZARD_STEPS[target - 1]!,
                currentStep: activeStep,
                entryStep,
              })
            }
            onJumpToStep={(target) => navigateToStep(AGENT_ARC_WIZARD_STEPS[target - 1]! as Step, "step_indicator")}
          />
        )}
      </>
    );
  }

  return (
    <Dialog
      open={effectiveOnboardingOpen}
      onOpenChange={(open) => {
        if (!open) {
          handleClose();
        }
      }}
    >
      <DialogPortal>
        {/* Plain div instead of DialogOverlay — Radix's overlay wraps in
            RemoveScroll which blocks wheel events on our custom (non-DialogContent)
            scroll container. A plain div preserves the background without scroll-locking. */}
        <div className={cn("fixed inset-0 z-50 bg-background", isExiting && "fructa-onboarding-exit")} />
        {/* A deliberate hook for "the wizard mounted".

            The tests that assert it opens used to prove it by finding any text
            in the document — which, with the front door mocked to null in that
            suite, was only ever the close button's screen-reader label. Removing
            the button took the proof with it, and those tests would have gone on
            passing indefinitely if it had stayed. A named anchor says what they
            mean rather than depending on whatever happens to render. */}
        <div
          ref={wizardRef}
          data-testid="onboarding-wizard"
          data-onboarding-step={step}
          data-onboarding-layout-step={step}
          role="dialog"
          aria-modal="true"
          aria-label="Fructa onboarding"
          tabIndex={-1}
          className={cn(
            "fixed inset-0 z-50 flex outline-none",
            isExiting ? "fructa-onboarding-exit" : "fructa-first-view-in",
          )}
          onKeyDown={handleKeyDown}
        >
          {/* Scrollable slide area with a footer pair that stays put. The footer
              lives outside the scroll area so a changing step (or a growing
              connect card) never pushes Next/Back around or off screen. */}
          <div className="flex h-full w-full flex-col overflow-hidden">
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div
                className={cn(
                  "onboarding-content-frame mx-auto flex min-h-full w-full flex-col px-8 pt-8 sm:px-10 sm:pt-9",
                  // 40px sides, so the column inside the 560px frame is 480px:
                  // the measure the connect sequence is drawn to. Step 1 takes
                  // the arc's measure too, so changing screens never moves the
                  // footer pair's edges.
                  isAgentArcStep || step === 1
                    ? "w-(--sz-560px) max-w-full"
                    : "w-full max-w-md",
                )}
              >
                <div className="flex flex-1 flex-col pb-4">
                  <div ref={setContentGroupNode} className="my-auto flex w-full shrink-0 flex-col">
                  <div ref={stepperRef} className="w-full shrink-0 flow-root pt-3 -mb-3 [will-change:transform]">
                  {renderStepper(step)}
                  </div>
                  <AnimatePresence initial={false}>
                    {isAgentHeroStep && (
                      <TransitioningHeader
                        key="onboarding-agent-header"
                        visible={isAgentHeroStep}
                        containerRef={headerRef}
                      >
                        <div className="flex flex-col items-center gap-2 pb-2">
                          <div className="onboarding-hero relative -mb-10 size-60">
                            <OnboardingCharacter
                              appearance={agentAppearance}
                              awake={step === 5 || characterWoken}
                              enterDelay={step === 3 ? motionSeconds("--onboarding-motion-hero-delay") : 0}
                              onWake={() => setCharacterWoken(true)}
                              className="size-full"
                            />
                          </div>
                          <AgentPreview agentName={agentName} agentRole="" />
                        </div>
                      </TransitioningHeader>
                    )}
                  </AnimatePresence>
                  <div className="w-full shrink-0">
                  <AnimatePresence mode="sync" initial={arrival}>
                    <OnboardingSlide key={`onboarding-slide-${step}`} step={step}>
              {/* The slide's heading and supporting line. The hero itself is
                  the persistent block above, so it can move between agent
                  steps without disappearing. */}
              {(step === 1 || (step >= 3 && step <= 5)) && (
                <div className="onboarding-heading-block mb-6">
                  {step === 1 ? (
                    <OnboardingHeading center title="What is the name of your organization?" />
                  ) : (
                    <>
                      <OnboardingHeading
                        center
                        title={
                          step === 3
                            ? "Create your first agent"
                            : step === 4
                              ? connectModelHeading
                              : "Let's get started..."
                        }
                      />
                      {(step === 4 || step === 5) && (
                        <p className="pt-2 text-center text-base leading-relaxed text-muted-foreground">
                          {step === 4
                            ? "Fructa runs on local models, subscriptions, or API keys."
                            : `${agentName.trim() || "Your first agent"} is ready to work!`}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Step content. The slide wrapper above owns the fade; these
                  wrappers are plain layout so nothing inside pulls upward on
                  the way out. */}
              {/* Step 1: name the organization — the wizard's first screen now
                  that the Build / Grow front door is gone. Its heading and
                  welcome sit in the shared block above, so the walk into the
                  agent step swaps words rather than screens. The field is the
                  agent step's field: same label, same filled surface, same
                  measure — the two questions the wizard asks present the same
                  target. */}
              {step === 1 && (
                <div className="mx-auto flex w-full flex-col gap-9">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="onboarding-company-name">Name</Label>
                    <div className="relative">
                      <Input
                        id="onboarding-company-name"
                        aria-describedby="onboarding-company-name-hint"
                        className="onboarding-quiet-field h-(--sz-44px) rounded-lg border-transparent bg-muted pr-12 shadow-none focus-visible:border-transparent focus-visible:ring-0 dark:bg-muted"
                        placeholder="e.g. Acme Labs"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && companyName.trim()) {
                            e.preventDefault();
                            void handleCreateCompany();
                          }
                        }}
                        autoFocus
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg border border-border/80 bg-background/40 text-muted-foreground"
                      >
                        <CornerDownLeft className="size-4" />
                      </span>
                    </div>
                    <p id="onboarding-company-name-hint" className="text-sm text-muted-foreground">
                      You can always change this later
                    </p>
                  </div>
                </div>
              )}

              {/* Step 3: the name, and only the name. The role picker went with
                  the question it was asking — a customer naming their first
                  agent is describing what it does, and the placeholder carries
                  the range of answers that fit. Hiring uses the neutral
                  `general` role; a specific one can be set later, where there
                  is context to choose it in. */}
              {step === 3 && (
                <div className="mx-auto flex w-full flex-col gap-9">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="onboarding-agent-name">Agent name</Label>
                    <div className="relative">
                      <Input
                        id="onboarding-agent-name"
                        className="onboarding-quiet-field h-(--sz-44px) rounded-lg border-transparent bg-muted pr-12 shadow-none focus-visible:border-transparent focus-visible:ring-0 dark:bg-muted"
                        placeholder="e.g. Chief of staff"
                        value={agentName}
                        onChange={(e) => setAgentName(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.nativeEvent.isComposing && agentName.trim()) {
                              e.preventDefault();
                              advanceFromAgentStep();
                            }
                        }}
                        autoFocus
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg border border-border/80 bg-background/40 text-muted-foreground"
                      >
                        <CornerDownLeft className="size-4" />
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: Connect a model — pick a provider first, then authenticate with subscription or API key */}
              {step === 4 && (
                <div className="space-y-6">
                  {canUseCloudTrialStarter && !sourceSelected && (
                    <div className="rounded-xl border border-border bg-card p-4 shadow-xs space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Sparkles className="size-4 text-primary" />
                            <span className="text-sm font-semibold text-foreground">
                              Start right away
                            </span>
                            <Badge variant="secondary" className="rounded-full text-xs">
                              {resolveCloudTrialModel(cloudTrialStatus?.defaultModel).split("/").pop() ?? "Starter"}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Try Fructa right away without connecting an account. We’ll ask you to connect a model provider when it’s time to continue.
                          </p>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => void handleStartWithCloudTrial()}
                          disabled={startingCloudTrial || loading}
                          className="shrink-0"
                        >
                          {startingCloudTrial ? (
                            <>
                              <Loader2 className="size-3.5 mr-1.5 animate-spin" />
                              Starting…
                            </>
                          ) : (
                            <>
                              Start free
                              <ArrowRight className="size-3.5 ml-1.5" />
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                  {mobileDesktopHandoffAvailable && createdCompanyId && desktopOnboardingDestination && (
                    <MobileDesktopNudge
                      key={createdCompanyId}
                      destination={desktopOnboardingDestination}
                      companyId={createdCompanyId}
                      onDismiss={() => {
                        setDesktopNudgeDismissedFor(createdCompanyId);
                        modelSourceContainer.current?.querySelector<HTMLElement>('[role="radio"]')?.focus();
                      }}
                    />
                  )}
                  <div ref={modelSourceContainer}>
                    <ModelSourceTiles
                      label="Model source"
                      keyboardNumbers
                      numpad
                      sources={modelSourceTiles}
                      mode={null}
                      selectedId={activeManagedHarness ? activeManagedHarness.choiceId : sourceSelected ? selectedModelSourceId ?? adapterType : null}
                      collapsed={sourceSelected}
                      onSelect={(id) => {
                        if (sourceSelectedRef.current) return;
                        const providerPreset = ONBOARDING_PROVIDER_PRESETS[id];
                        if (providerPreset) {
                          if (!createdCompanyId) return;
                          setProviderSetupEntry({ sourceId: id, preset: providerPreset });
                          return;
                        }
                        const managedPluginKey = parseManagedAiHarnessChoiceId(id);
                        if (managedPluginKey) {
                          const matched = managedHarnesses.find((item) => item.pluginKey === managedPluginKey);
                          if (!matched) return;
                          captureOnboardingModelSourceSelected({
                            adapterType: matched.baseHarness,
                            provider: matched.slug,
                            credentialMode: "api_key",
                            companyId: createdCompanyId,
                          });
                          setSelectedModelSourceId(id);
                          setSelectedManagedHarnessKey(matched.pluginKey);
                          setSourcePicked(true);
                          setConnectPhase("ready");
                          setGatewayConnection(undefined);
                          connectedProviderRef.current = null;
                          setError(null);
                          setAdapterEnvResult(null);
                          setAdapterEnvError(null);
                          return;
                        }
                        const source = modelSourceTiles.find((entry) => entry.id === id);
                        let nextAdapterType = source?.adapterType ?? modelSourceAdapterById.get(id) ?? id;
                        if (id === "gemini") {
                          nextAdapterType = antigravityAvailable ? "antigravity_runtime" : "gemini_local";
                        }
                        const authOverride = SOURCE_AUTH_OVERRIDES[id];
                        const apiOnly = Boolean(authOverride?.forceApiKey)
                          || API_KEY_ONLY_ONBOARDING_SOURCES.has(nextAdapterType);
                        captureOnboardingModelSourceSelected({
                          adapterType: nextAdapterType,
                          provider: aiProviderForAdapter(nextAdapterType) ?? nextAdapterType,
                          credentialMode: apiOnly ? "api_key" : "subscription",
                          companyId: createdCompanyId,
                        });
                        setSelectedModelSourceId(id);
                        setSelectedManagedHarnessKey(null);
                        setSourcePicked(true);
                        setAdapterType(nextAdapterType);
                        setCredentialMode(apiOnly ? "api" : "subscription");
                        setConnectPhase(nextAdapterType === "opencode_local" || apiOnly ? "ready" : "loading");
                        setGatewayConnection(undefined);
                        connectedProviderRef.current = null;
                        setLocalBaseUrl("");
                        setOpencodeConsoleKey("");
                        setError(null);
                        setAdapterEnvResult(null);
                        setAdapterEnvError(null);
                        if (nextAdapterType !== adapterType) setRunner("auto");
                        if (id === "gemini") {
                          setModel(nextAdapterType === "antigravity_runtime" ? "gemini-3.8-flash" : "gemini-3.1-pro-preview");
                        } else if (authOverride?.defaultModel !== undefined) {
                          setModel(authOverride.defaultModel);
                        } else if (nextAdapterType === "opencode_local") {
                          setModel("");
                        } else if (nextAdapterType !== adapterType) {
                          setModel("");
                        }
                      }}
                    />
                    {!sourceSelected && numberedModelSourceCount > 1 ? (
                      <p className="onboarding-shortcut-hint mt-3 text-center text-xs text-muted-foreground">
                        Press 1–9 to pick a source, or 0 for more
                      </p>
                    ) : null}

                    {adapterRegistryLoaded && recommendedAdapters.length === 0 && managedHarnesses.length === 0 && (
                      <p role="status" className="text-sm text-muted-foreground">
                        No local or cloud model sources are available on this instance. Ask an administrator to enable one,
                        or exit setup and choose New Agent on the Agents page to use another provider.
                      </p>
                    )}
                  </div>

                  {providerSetupEntry && createdCompanyId ? (
                    <OnboardingGatewaySetup
                      key={providerSetupEntry.sourceId}
                      open
                      showTrigger={false}
                      onOpenChange={(nextOpen) => {
                        if (!nextOpen) setProviderSetupEntry(null);
                      }}
                      companyId={createdCompanyId}
                      agentId={setupAgentId ?? undefined}
                      environmentId={resolvedLoginEnvironmentId ?? undefined}
                      adapterType={providerSetupEntry.preset.provider === "bedrock" ? "claude_local" : "hermes_local"}
                      initialProvider={providerSetupEntry.preset.provider}
                      initialProtocol={providerSetupEntry.preset.protocol}
                      initialBaseUrl={providerSetupEntry.preset.baseUrl}
                      providerLabel={providerSetupEntry.preset.label}
                      title={`${providerSetupEntry.preset.label} connection`}
                      onComplete={(binding) => {
                        const entry = providerSetupEntry;
                        const nextAdapter =
                          entry.preset.provider === "bedrock" || binding.provider === "anthropic"
                            ? "claude_local"
                            : "hermes_local";
                        setProviderSetupEntry(null);
                        setSelectedModelSourceId(entry.sourceId);
                        setSelectedManagedHarnessKey(null);
                        setSourcePicked(true);
                        setAdapterType(nextAdapter);
                        setCredentialMode("api");
                        setConnectPhase("ready");
                        setGatewayConnection({ companyId: createdCompanyId, adapterType: nextAdapter, binding });
                        connectedProviderRef.current = null;
                        setLocalBaseUrl("");
                        setModel("");
                        setError(null);
                        setAdapterEnvResult(null);
                        setAdapterEnvError(null);
                        if (nextAdapter !== adapterType) setRunner("auto");
                      }}
                    />
                  ) : null}

                  <div ref={step4DetailRef} className="relative space-y-6" tabIndex={-1}>
                  <AnimatePresence initial={false} mode="popLayout">
                  {sourceSelected && createdCompanyId ? (
                    <motion.div key="step4-detail" className="space-y-6" {...STEP4_DETAIL_MOTION}>
                  {sourceSelected && createdCompanyId && activeManagedHarness && (
                    <OnboardingManagedHarnessStep
                      managedHarness={activeManagedHarness}
                      preparingEnvironment={!setupPrepared && !createdAgentId && !setupError}
                      setupError={setupError}
                      loading={loading}
                      error={visibleError}
                      canSubmit={Boolean(agentName.trim())}
                      onPrimarySubmitRef={step4PrimarySubmitRef}
                      onBack={() => {
                        connectAttemptRef.current++;
                        hiringAgentRef.current = null;
                        setLoading(false);
                        setSelectedManagedHarnessKey(null);
                        setSourcePicked(false);
                        setConnectPhase("idle");
                        setError(null);
                      }}
                      onSubmit={() => {
                        if (Date.now() - lastStep4EnterAtRef.current > 250) {
                          captureOnboardingStepSubmitted({
                            step: "connect_model",
                            via: "button",
                            companyId: createdCompanyId,
                          });
                        }
                        void handleConnectManagedHarness(activeManagedHarness);
                      }}
                      onRetrySetup={() => {
                        setSetupError(false);
                        setError(null);
                        setSetupAttempt((n) => n + 1);
                      }}
                    />
                  )}

                  {sourceSelected && createdCompanyId && !activeManagedHarness && adapterType === "opencode_local" && selectedModelSourceId !== "local" && (
                    <div className="overflow-hidden rounded-lg border border-border bg-card">
                      <div className="flex items-start gap-3 border-b border-border px-4 py-3">
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md border border-border bg-muted text-[var(--fructa-accent,#ff6b2c)]">
                          <Cpu className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                            OpenCode harness
                          </p>
                          <p className="text-sm font-medium text-foreground">OpenCode models</p>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            Console key, Go, or your own provider key — read from <span className="font-mono">~/.local/share/opencode</span>.
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={loading || localModelsQuery.isFetching}
                          onClick={() => void localModelsQuery.refetch()}
                        >
                          {localModelsQuery.isFetching ? "Checking…" : "Re-check"}
                        </Button>
                      </div>
                      <div className="space-y-4 px-4 py-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <Label htmlFor="onboarding-opencode-key">OpenCode Console key</Label>
                            <a
                              href="https://opencode.ai/auth"
                              target="_blank"
                              rel="noreferrer noopener"
                              className="text-xs font-medium text-foreground underline underline-offset-2"
                            >
                              Get key ↗
                            </a>
                          </div>
                          <Input
                            id="onboarding-opencode-key"
                            type="password"
                            value={opencodeConsoleKey}
                            onChange={(event) => setOpencodeConsoleKey(event.target.value)}
                            placeholder="Optional if OpenCode is already signed in or on Go"
                            autoComplete="off"
                            className="font-mono"
                          />
                          <p className="text-xs text-muted-foreground">
                            Already signed in to OpenCode Console or Go? Leave this blank and pick a model below.
                          </p>
                        </div>
                        {localModelsQuery.isLoading ? (
                          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Loader2 className="size-3.5 animate-spin" />
                            Looking for OpenCode models…
                          </p>
                        ) : localModelsQuery.isError ? (
                          <div role="alert" className="space-y-2 text-xs text-destructive">
                            <p>OpenCode is missing or not configured. Install it, then re-check.</p>
                            <code className="block rounded-md border border-border bg-muted px-2.5 py-2 font-mono text-[11px] text-foreground">
                              curl -fsSL https://opencode.ai/install | bash
                            </code>
                          </div>
                        ) : localModels && localModels.length > 0 ? (
                          <ModelDropdown
                            models={localModels}
                            value={model}
                            onChange={setModel}
                            open={modelOpen}
                            onOpenChange={setModelOpen}
                            allowDefault={false}
                            required
                            groupByProvider={false}
                            creatable={false}
                            presentation="native"
                          />
                        ) : (
                          <div className="space-y-1.5">
                            <Label htmlFor="onboarding-local-model">Model</Label>
                            <Input
                              id="onboarding-local-model"
                              value={model}
                              onChange={(event) => setModel(event.target.value)}
                              placeholder="local/qwopus-q6-vision"
                              className="font-mono"
                            />
                            <p className="text-xs text-muted-foreground">
                              OpenCode exposed no models automatically. Enter a provider/model id from your OpenCode config, or add an OpenCode Console key.
                            </p>
                          </div>
                        )}
                        {visibleError && (
                          <p role="alert" className="text-xs text-destructive">{visibleError}</p>
                        )}
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              connectAttemptRef.current++;
                              hiringAgentRef.current = null;
                              setLoading(false);
                              setAdapterEnvLoading(false);
                              setSourcePicked(false);
                              setCredentialMode("subscription");
                              setConnectPhase("idle");
                              setGatewayConnection(undefined);
                              connectedProviderRef.current = null;
                              setModel("");
                              setOpencodeConsoleKey("");
                              setError(null);
                              setAdapterEnvResult(null);
                              setAdapterEnvError(null);
                            }}
                          >
                            ← Back
                          </Button>
                          <Button
                            type="button"
                            disabled={!model.trim() || loading || adapterEnvLoading || localModelsQuery.isLoading}
                            onClick={() => {
                              captureOnboardingStepSubmitted({
                                step: "connect_model",
                                via: "button",
                                companyId: createdCompanyId,
                              });
                              void handleGiveHeartbeat();
                            }}
                          >
                            {loading ? (
                              <>
                                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                                Connecting…
                              </>
                            ) : (
                              <>
                                Connect OpenCode
                                <ArrowRight className="ml-1.5 size-3.5" />
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {sourceSelected && createdCompanyId && !activeManagedHarness && selectedModelSourceId === "local" && (
                    <div className="overflow-hidden rounded-lg border border-border bg-card">
                      <div className="flex items-start gap-3 border-b border-border px-4 py-3">
                        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md border border-border bg-muted text-[var(--fructa-accent,#ff6b2c)]">
                          <Cpu className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                            Local runners
                          </p>
                          <p className="text-sm font-medium text-foreground">Models on this machine</p>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            Probed Ollama, LM Studio, llama.cpp, Docker Model Runner, Jan, and local gateways. No API key needed.
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={loading || localRunnerProbe.isFetching}
                          onClick={() => void localRunnerProbe.refetch()}
                        >
                          {localRunnerProbe.isFetching ? "Probing…" : "Re-check"}
                        </Button>
                      </div>
                      <div className="space-y-4 px-4 py-4">
                        {localRunnerProbe.isLoading ? (
                          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Loader2 className="size-3.5 animate-spin" />
                            Probing local runners…
                          </p>
                        ) : localRunnerProbe.isError ? (
                          <p role="alert" className="text-xs text-destructive">
                            Could not probe local runners. Enter a base URL and model below.
                          </p>
                        ) : localRunnerProbe.data && localRunnerProbe.data.length > 0 ? (
                          <div className="space-y-3">
                            {localRunnerProbe.data.map((runner) => (
                              <div key={runner.id} className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-medium text-foreground">{runner.name}</p>
                                  <span className="font-mono text-[10px] text-muted-foreground">:{runner.port}</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {runner.models.map((entry) => {
                                    const offline = entry.online === false;
                                    return (
                                      <button
                                        key={entry.id}
                                        type="button"
                                        disabled={offline}
                                        title={
                                          offline
                                            ? `Offline${entry.backend ? ` on ${entry.backend}` : ""}`
                                            : [entry.backend, entry.description].filter(Boolean).join(" · ") || entry.id
                                        }
                                        onClick={() => {
                                          if (offline) return;
                                          setModel(entry.id);
                                          setLocalBaseUrl(runner.baseUrl);
                                        }}
                                        className={
                                          "inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-[11px] transition-colors " +
                                          (offline
                                            ? "cursor-not-allowed border-border/50 bg-background/20 text-muted-foreground/50"
                                            : model === entry.id
                                              ? "border-foreground/30 bg-accent text-foreground"
                                              : "border-border bg-background/40 text-muted-foreground hover:bg-accent/40")
                                        }
                                      >
                                        <span className="truncate">{entry.id}</span>
                                        {offline ? (
                                          <span className="shrink-0 rounded-full border border-border/70 px-1.5 py-px font-sans text-[9px] uppercase tracking-[0.12em] text-muted-foreground/70">
                                            offline
                                          </span>
                                        ) : null}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            No local runner answered on ports 11434, 1234, 9931, 12434, or 1337. Enter a base URL and model below.
                          </p>
                        )}
                        {(!localRunnerProbe.data || localRunnerProbe.data.length === 0) && (
                          <div className="grid gap-3 sm:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
                            <div className="space-y-1.5">
                              <Label htmlFor="onboarding-local-base-url">Base URL</Label>
                              <Input
                                id="onboarding-local-base-url"
                                value={localBaseUrl}
                                onChange={(event) => setLocalBaseUrl(event.target.value)}
                                placeholder="http://127.0.0.1:11434/v1"
                                className="font-mono text-xs"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor="onboarding-local-model">Model</Label>
                              <Input
                                id="onboarding-local-model"
                                value={model}
                                onChange={(event) => setModel(event.target.value)}
                                placeholder="llama3.3"
                                className="font-mono text-xs"
                              />
                            </div>
                          </div>
                        )}
                        {model ? (
                          <p className="text-xs text-muted-foreground">
                            Selected model: <span className="font-mono text-foreground">{model}</span>
                            {localBaseUrl ? <> · <span className="font-mono">{localBaseUrl}</span></> : null}
                          </p>
                        ) : null}
                        {connectProgress && (
                          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Loader2 className="size-3.5 animate-spin" />
                            {connectProgress}
                          </p>
                        )}
                        {(visibleError || visibleAdapterEnvError) && (
                          <p role="alert" className="text-xs text-destructive">{visibleAdapterEnvError || visibleError}</p>
                        )}
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              connectAttemptRef.current++;
                              hiringAgentRef.current = null;
                              setLoading(false);
                              setAdapterEnvLoading(false);
                              setSourcePicked(false);
                              setCredentialMode("subscription");
                              setConnectPhase("idle");
                              setGatewayConnection(undefined);
                              connectedProviderRef.current = null;
                              setModel("");
                              setLocalBaseUrl("");
                              setError(null);
                              setAdapterEnvResult(null);
                              setAdapterEnvError(null);
                            }}
                          >
                            ← Back
                          </Button>
                          <Button
                            type="button"
                            disabled={!model.trim() || !localBaseUrl.trim() || loading || adapterEnvLoading || localRunnerProbe.isLoading || (!setupPrepared && !createdAgentId && !setupError)}
                            onClick={() => {
                              captureOnboardingStepSubmitted({
                                step: "connect_model",
                                via: "button",
                                companyId: createdCompanyId,
                              });
                              void handleGiveHeartbeat();
                            }}
                          >
                            {loading ? (
                              <>
                                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                                Connecting…
                              </>
                            ) : (
                              <>
                                Connect local model
                                <ArrowRight className="ml-1.5 size-3.5" />
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {sourceSelected && createdCompanyId && !activeManagedHarness && selectedModelSourceId === "gemini" && (
                    <div className="mb-3 flex items-center justify-end gap-2">
                      <Label htmlFor="onboarding-gemini-runner" className="text-xs text-muted-foreground">Runner</Label>
                      <select
                        id="onboarding-gemini-runner"
                        aria-label="Gemini runner"
                        value={adapterType}
                        onChange={(event) => {
                          const next = event.target.value;
                          connectAttemptRef.current++;
                          hiringAgentRef.current = null;
                          setLoading(false);
                          setAdapterType(next);
                          setRunner("auto");
                          setCredentialMode(next === "gemini_local" ? "api" : "subscription");
                          setConnectPhase(next === "gemini_local" ? "ready" : "loading");
                          setModel(next === "gemini_local" ? "gemini-3.1-pro-preview" : "gemini-3.8-flash");
                          setGatewayConnection(undefined);
                          connectedProviderRef.current = null;
                          setError(null);
                          setAdapterEnvResult(null);
                          setAdapterEnvError(null);
                        }}
                        className="h-8 rounded-md border border-border bg-card px-2 text-xs text-foreground outline-none focus-visible:ring-ring/50 focus-visible:ring-(length:--rad-3)"
                      >
                        {antigravityAvailable ? <option value="antigravity_runtime">Antigravity (agy)</option> : null}
                        {recommendedAdapters.some((adapter) => adapter.type === "gemini_local") ? (
                          <option value="gemini_local">Gemini CLI</option>
                        ) : null}
                      </select>
                    </div>
                  )}

                  {sourceSelected && createdCompanyId && !activeManagedHarness && adapterType !== "opencode_local" && isOnboardingAdapterType(adapterType) && (
                    <ProviderAuthStep
                      key={createdCompanyId}
                      companyId={createdCompanyId}
                      adapterType={adapterType}
                      providerLabel={modelSourceTiles.find((source) => source.id === selectedModelSourceId)?.label}
                      providerIconType={selectedModelSourceId === "gemini" ? "gemini_local" : undefined}
                      providerEnvKey={activeSourceAuth?.envKey}
                      providerDirectEnvKey={activeSourceAuth?.directEnvKey}
                      providerForceApiKey={activeSourceAuth?.forceApiKey}
                      providerExtraEnv={activeSourceAuth?.extraEnv}
                      providerApiKeyHelp={activeSourceAuth?.apiKeyHelp}
                      environmentId={candidateHostId}
                      canLogin={candidateSupportsPty}
                      requiresAgent={candidateRequiresAgent}
                      agentId={loginComputer.ownComputer ? loginAgentId ?? undefined : undefined}
                      loginHostPending={!loginComputer.ready}
                      loginComputerError={loginComputerError}
                      onRetryLoginComputer={() => void retryLoginComputer()}
                      retryingLoginComputer={retryingLoginComputer}
                      localEnvironment={resolvedLoginEnvironment?.driver === "local"}
                      preparingEnvironment={!setupPrepared && !createdAgentId && !setupError}
                      allowSavedCredentials={false}
                      setAsDefaultOnCreate
                      initialMethod={credentialMode}
                      showProviderHeader={false}
                      availableAdapterTypes={offeredSourceTypes}
                      onSwitchProvider={(target) => {
                        const targetSource = modelSourceTiles.find(
                          (source) => !source.more && (source.adapterType ?? source.id) === target,
                        );
                        setSelectedModelSourceId(targetSource?.id ?? target);
                        setAdapterType(target);
                        setRunner("auto");
                        setModel(SOURCE_AUTH_OVERRIDES[targetSource?.id ?? ""]?.defaultModel ?? "");
                        setGatewayConnection(undefined);
                        connectedProviderRef.current = null;
                        setError(null);
                        setAdapterEnvResult(null);
                        setAdapterEnvError(null);
                      }}
                      openedClaudeSessionId={openedClaudeSessionId}
                      onOpenedClaudeSessionIdChange={setOpenedClaudeSessionId}
                      disabled={!runnerDiscoveryReady || (!setupPrepared && !createdAgentId && !setupError)}
                      externalBusy={loading || adapterEnvLoading}
                      externalProgressLabel={connectProgress}
                      externalError={visibleError}
                      externalApiKeyRejected={credentialMode === "api" && adapterEnvResult?.status === "fail"}
                      compactFooter={Boolean(showAdvancedSetup)}
                      onMethodChange={(from, to) => {
                        captureOnboardingCredentialModeSwitched({
                          fromMode: from === "api" ? "api_key" : "subscription",
                          toMode: to === "api" ? "api_key" : "subscription",
                          adapterType,
                          companyId: createdCompanyId,
                        });
                        setCredentialMode(to);
                        setGatewayConnection(undefined);
                        connectedProviderRef.current = null;
                        setError(null);
                        setAdapterEnvResult(null);
                        setAdapterEnvError(null);
                      }}
                      onActiveMethodSync={setCredentialMode}
                      onPhaseChange={setConnectPhase}
                      onOAuthEvent={(stage, phase) => {
                        captureOnboardingOAuthProgress({
                          stage,
                          provider: managedProvider ?? adapterType,
                          adapterType,
                          phase,
                          companyId: createdCompanyId,
                        });
                      }}
                      onApiKeySubmitted={({ usedSavedKey }) => {
                        captureOnboardingApiKeySubmitted({
                          provider: managedProvider ?? adapterType,
                          adapterType,
                          usedSavedKey,
                          companyId: createdCompanyId,
                        });
                      }}
                      onApiKeySaveFailed={() => {
                        captureOnboardingStepFailed({
                          step: "connect_model",
                          reason: "api_key_save_failed",
                          companyId: createdCompanyId,
                          provider: managedProvider ?? adapterType,
                          adapterType,
                          method: "api_key",
                        });
                      }}
                      onLoginFailed={() => {
                        captureOnboardingStepFailed({
                          step: "connect_model",
                          reason: "subscription_login_failed",
                          companyId: createdCompanyId,
                          provider: managedProvider ?? adapterType,
                          adapterType,
                          method: "subscription",
                        });
                      }}
                      onPrimarySubmitRef={step4PrimarySubmitRef}
                      apiCardInstructionOverride={
                        hasGatewaySelection || connectionModels
                          ? "Choose a model for your saved connection"
                          : undefined
                      }
                      apiCardOverride={
                        hasGatewaySelection || connectionModels ? (
                          <>
                            {hasGatewaySelection &&
                              (gatewayLookupFailed ? (
                                <>
                                  <p role="alert" className="text-sm text-destructive">
                                    Your saved gateway connection could not be loaded. Retry to choose a model and connect your agent.
                                  </p>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    disabled={loading || adapterEnvLoading}
                                    onClick={() => {
                                      void connectionModelState.refresh();
                                    }}
                                  >
                                    Retry loading connection
                                  </Button>
                                </>
                              ) : (
                                <p role="status" className="text-sm text-muted-foreground">
                                  {connectionModelState.refreshing
                                    ? "Loading your saved gateway connection…"
                                    : "Gateway connection saved. Choose a model, then Connect to test it and finish setting up your agent."}
                                </p>
                              ))}
                            {connectionModels && (
                              <ModelDropdown
                                models={connectionModels.models}
                                value={model}
                                onChange={setModel}
                                open={modelOpen}
                                onOpenChange={setModelOpen}
                                allowDefault={false}
                                required
                                groupByProvider={false}
                                creatable={connectionModels.models.length === 0}
                                presentation="native"
                              />
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              disabled={loading || adapterEnvLoading}
                              onClick={() => {
                                setGatewayConnection(undefined);
                                setModel("");
                              }}
                            >
                              Use a different API key
                            </Button>
                          </>
                        ) : undefined
                      }
                      footerPrimaryOverride={
                        setupError
                          ? {
                              label: "Retry",
                              onClick: () => {
                                setSetupError(false);
                                setError(null);
                                setSetupAttempt((n) => n + 1);
                              },
                            }
                          : hasGatewaySelection
                            ? {
                                label: "Connect",
                                disabled: !connectionModelReady || loading || adapterEnvLoading,
                                onClick: () => {
                                  if (Date.now() - lastStep4EnterAtRef.current > 250) {
                                    captureOnboardingStepSubmitted({
                                      step: "connect_model",
                                      via: "button",
                                      companyId: createdCompanyId,
                                    });
                                  }
                                  setConnectAnalyticsOverride(null);
                                  void handleGiveHeartbeat({ env: {}, aiConnection: gatewayConnection?.binding });
                                },
                              }
                            : null
                      }
                      advancedSlot={
                        showAdvancedSetup ? (
                          <details
                            className="mt-2 space-y-3"
                            onToggle={(event) => {
                              captureOnboardingAdvancedToggled({
                                adapterType,
                                open: event.currentTarget.open,
                                companyId: createdCompanyId,
                              });
                            }}
                          >
                            <summary className="cursor-pointer text-sm text-muted-foreground">
                              Advanced
                            </summary>
                            <OnboardingGatewaySetup
                              companyId={createdCompanyId}
                              agentId={setupAgentId ?? undefined}
                              environmentId={resolvedLoginEnvironmentId ?? undefined}
                              adapterType={adapterType}
                              disabled={loading || adapterEnvLoading}
                              className="-ml-3"
                              onComplete={(binding) => {
                                setGatewayConnection({ companyId: createdCompanyId, adapterType, binding });
                                setModel("");
                                setError(null);
                              }}
                            />
                          </details>
                        ) : undefined
                      }
                      diagnosticsSlot={
                        !loading && (visibleAdapterEnvError || (adapterEnvResult && adapterEnvResult.status !== "pass")) ? (
                          <div className="space-y-2 rounded-md border border-border p-3">
                            {visibleAdapterEnvError && (
                              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-(length:--text-micro) text-destructive">
                                {visibleAdapterEnvError}
                              </div>
                            )}

                            {runnerDiscoveryError && (
                              <Button
                                type="button"
                                variant="outline"
                                disabled={
                                  runnerDiscovery.isFetching ||
                                  loginEnvironmentsFetching ||
                                  loginSettingsFetching ||
                                  loginPolicyFetching
                                }
                                onClick={() => void retryRunnerAvailability()}
                              >
                                Retry setup
                              </Button>
                            )}

                            {adapterEnvResult && adapterEnvResult.status === "pass" ? (
                              <div className="space-y-2 animate-in fade-in slide-in-from-bottom-1 duration-300">
                                <div
                                  className="status-chip flex items-center gap-2 rounded-md border px-2.5 py-2 text-(length:--text-micro)"
                                  style={{ "--sc": "var(--status-task-done)" } as CSSProperties}
                                >
                                  <Check className="size-3.5 shrink-0" />
                                  <span className="font-medium">Passed</span>
                                </div>
                                <AdapterEnvironmentResult
                                  result={adapterEnvResult}
                                  showHints={localLoginHealth.isSuccess && !cloudInstance}
                                />
                              </div>
                            ) : adapterEnvResult ? (
                              <AdapterEnvironmentResult
                                result={adapterEnvResult}
                                showHints={localLoginHealth.isSuccess && !cloudInstance}
                              />
                            ) : null}

                            {shouldSuggestUnsetAnthropicApiKey && (
                              <div className={`rounded-md border ${uiStyle("border-amber-300/60 bg-amber-50/40", "border-warning/30 bg-warning-surface")} px-2.5 py-2 space-y-2`}>
                                <p className={`text-(length:--text-micro) ${uiStyle("text-amber-900/90", "text-warning")} leading-relaxed`}>
                                  Claude failed while{" "}
                                  <span className="font-mono">ANTHROPIC_API_KEY</span>{" "}
                                  is set. You can clear it in this adapter config and retry the probe.
                                </p>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2.5 text-xs"
                                  disabled={adapterEnvLoading || unsetAnthropicLoading}
                                  onClick={() => void handleUnsetAnthropicApiKey()}
                                >
                                  {unsetAnthropicLoading ? "Retrying..." : "Unset ANTHROPIC_API_KEY"}
                                </Button>
                              </div>
                            )}

                            {adapterEnvResult &&
                              adapterEnvResult.status === "fail" &&
                              localLoginHealth.isSuccess &&
                              !cloudInstance &&
                              !isAntigravity && (
                                <div className="rounded-md border border-border/70 bg-muted/20 px-2.5 py-2 text-(length:--text-micro) space-y-1.5">
                                  <p className="font-medium">Manual debug</p>
                                  <p className="text-muted-foreground font-mono break-all">
                                    {adapterType === "codex_local"
                                      ? "codex exec --json -"
                                      : adapterType === "grok_local"
                                        ? 'grok --single "Respond with hello." --output-format streaming-json'
                                        : "claude --print - --output-format stream-json --verbose"}
                                  </p>
                                  <p className="text-muted-foreground">
                                    Prompt: <span className="font-mono">Respond with hello.</span>
                                  </p>
                                  <p className="text-muted-foreground">
                                    If authentication fails, connect your subscription in the browser above or use an API key.
                                  </p>
                                </div>
                              )}
                          </div>
                        ) : undefined
                      }
                      onDraftChanged={() => {
                        setAdapterEnvResult(null);
                        adapterEnvResultAppliedStoredLoginRef.current = false;
                        setAdapterEnvError(null);
                        setError(null);
                      }}
                      onSessionCancelled={(sessionId) => {
                        dismissedLoginResumesRef.current.add(sessionId);
                        queryClient.removeQueries({
                          queryKey: ["onboarding-active-login-session", createdCompanyId ?? "none"],
                        });
                      }}
                      onConnected={async (connection) => {
                        if (Date.now() - lastStep4EnterAtRef.current > 250) {
                          captureOnboardingStepSubmitted({
                            step: "connect_model",
                            via: "button",
                            companyId: createdCompanyId,
                          });
                        }
                        setConnectAnalyticsOverride(null);
                        await handleGiveHeartbeat(connection);
                      }}
                      onBack={() => {
                        connectAttemptRef.current++;
                        hiringAgentRef.current = null;
                        activeClaudeQualification.current = null;
                        setLoading(false);
                        setAdapterEnvLoading(false);
                        setSourcePicked(false);
                        setCredentialMode("subscription");
                        setConnectPhase("idle");
                        setGatewayConnection(undefined);
                        connectedProviderRef.current = null;
                        setModel("");
                        setError(null);
                        setAdapterEnvResult(null);
                        adapterEnvResultAppliedStoredLoginRef.current = false;
                        setAdapterEnvError(null);
                      }}
                    />
                  )}
                    </motion.div>
                  ) : null}
                  </AnimatePresence>
                  </div>
                </div>
              )}

                            {/* Step 5: Review summary — organization, first agent, and model. */}
              {step === 5 && (
                <div className="mx-auto mt-2 w-full max-w-sm rounded-lg border border-border bg-card/60 px-4 py-3 text-xs">
                  <dl className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Organization</dt>
                      <dd className="truncate font-medium text-foreground">{companyName.trim() || "Your organization"}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">First agent</dt>
                      <dd className="truncate font-medium text-foreground">{agentName.trim() || "Chief of Staff"}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Model</dt>
                      <dd className="truncate font-mono text-foreground">{model.trim() || selectedModelSourceId || "Connected"}</dd>
                    </div>
                  </dl>
                </div>
              )}

              {/* Error (Step 4 Stage 2 renders errors inside ProviderAuthStep) */}
              {visibleError && !(step === 4 && sourceSelected) && (
                <div className="mt-3">
                  <p className="text-xs text-destructive">{visibleError}</p>
                </div>
              )}
                    </OnboardingSlide>
                  </AnimatePresence>
                  </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 1 shares the arc's footer so the pair keeps its shape and
                position from the first screen onward. In Step 4 Stage 2,
                ProviderAuthStep owns the footer directly. */}
            {(isAgentArcStep || step === 1) && !(step === 4 && sourceSelected) && (
              <div className="shrink-0 bg-background">
                <div className="mx-auto w-(--sz-560px) max-w-full px-8 pb-5 sm:px-10 sm:pb-6">
                {/* Keep the skip action in the fixed footer so it is always visible. */}
                {step === 4 && !sourceSelected && (
                <div data-onboarding-skip="" className="flex flex-col items-center gap-1 px-0 pt-2 text-center">
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto max-w-full px-2 py-1 text-xs whitespace-normal text-muted-foreground hover:text-foreground"
                    onClick={handleSkipWithoutModel}
                  >
                    Skip for now — explore without a model
                  </Button>
                  <p className="text-[11px] text-muted-foreground/80">
                    You can connect a model anytime from Agents or Settings.
                  </p>
                </div>
                )}
                <div className={step === 1
                  ? "-translate-y-32 [@media(max-height:750px)]:-translate-y-20"
                  : step === 4 && !sourceSelected
                    ? ""
                    : "-translate-y-20 [@media(max-height:750px)]:-translate-y-10"}>
                <FooterNav
                  compact={step === 4 && !sourceSelected}
                  inFlow={step === 4 && !sourceSelected}
                  primaryButtonRef={primaryButtonRef}
                  onBack={
                    canGoBackFromOnboardingStep({ currentStep: step, entryStep })
                      ? () => navigateToStep(backStepFrom(step), "back_button")
                      : undefined
                  }
                  primaryLabel={
                    step === 1
                      ? "Continue"
                      : step === 5
                        ? "Get started"
                        : step === 4
                          ? "Next"
                          : isFreeInferenceOnboarding
                            ? "Start chatting"
                            : "Next"
                  }
                  loadingLabel={
                    step === 1
                      ? "Creating..."
                      : step === 3 && isFreeInferenceOnboarding
                        ? "Starting..."
                        : "Launching..."
                  }
                  loading={step === 4 ? false : step === 3 ? (isFreeInferenceOnboarding && startingCloudTrial) : loading}
                  primaryDisabled={
                    step === 1
                      ? !companyName.trim() || loading
                      : step === 3
                        ? !agentName.trim() || (isFreeInferenceOnboarding && (startingCloudTrial || loading))
                        : step === 4
                          ? true
                          : loading || launchStateIncomplete
                  }
                  onPrimary={() => {
                    if (step === 1) {
                      captureOnboardingStepSubmitted({ step: "name_org", via: "button", companyId: createdCompanyId });
                      void handleCreateCompany();
                    } else if (step === 3) {
                      captureOnboardingStepSubmitted({ step: "create_agent", via: "button", companyId: createdCompanyId });
                      advanceFromAgentStep();
                    } else if (step === 5) {
                      handleLaunchToChat();
                    }
                  }}
                />
                </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogPortal>
    </Dialog>
  );
}

function AdapterEnvironmentResult({
  result,
  showHints,
}: {
  result: AdapterEnvironmentTestResult;
  showHints: boolean;
}) {
  const statusLabel =
    result.status === "pass"
      ? "Passed"
      : result.status === "warn"
      ? "Warnings"
      : "Failed";
  const statusClass =
    result.status === "pass"
      ? uiStyle("text-green-700 dark:text-green-300 border-green-300 dark:border-green-500/40 bg-green-50 dark:bg-green-500/10", "text-success border-success/30 bg-success-surface")
      : result.status === "warn"
      ? uiStyle("text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10", "text-warning border-warning/30 bg-warning-surface")
      : uiStyle("text-red-700 dark:text-red-300 border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/10", "text-destructive border-destructive/30 bg-danger-surface");

  return (
    <div className={`rounded-md border px-2.5 py-2 text-(length:--text-micro) ${statusClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{statusLabel}</span>
        <span className="opacity-80">
          {new Date(result.testedAt).toLocaleTimeString()}
        </span>
      </div>
      <div className="mt-1.5 space-y-1">
        {result.checks.map((check, idx) => (
          <div
            key={`${check.code}-${idx}`}
            className="leading-relaxed break-words"
          >
            <span className="font-medium uppercase tracking-wide opacity-80">
              {check.level}
            </span>
            <span className="mx-1 opacity-60">·</span>
            <span>{check.message}</span>
            {check.detail && (
              <span className="block opacity-75 break-all">
                ({check.detail})
              </span>
            )}
            {showHints && check.hint && (
              <span className="block opacity-90 break-words">
                Hint: {check.hint}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
