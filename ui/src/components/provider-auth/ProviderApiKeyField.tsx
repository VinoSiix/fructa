import { OnboardingCardField } from "../AdapterLoginChrome";
import { ANALYTICS_MASK_CLASS, ANALYTICS_NO_CAPTURE_CLASS } from "@/lib/analytics/privacy";
import {
  detectMismatchedApiKeyProvider,
  normalizeApiKeyInput,
  providerApiKeysHelp,
} from "../../lib/onboarding-login-helpers";
import { cn } from "@/lib/utils";

export type ProviderAuthAdapterType =
  | "claude_local"
  | "codex_local"
  | "grok_local"
  | "gemini_local"
  | "kimi_local"
  | "hermes_local"
  | "pi_local"
  | "cursor"
  | "antigravity_runtime"
  | "opencode_local";

export function ProviderApiKeyField({
  adapterType,
  value,
  describedBy,
  description,
  placeholder = "Enter API key here",
  rejected = false,
  disabled = false,
  autoFocus = true,
  apiKeyHelp: apiKeyHelpOverride,
  disableMismatchDetection = false,
  onChange,
  onSubmit,
  onSwitchProvider,
  availableAdapterTypes,
}: {
  adapterType: string;
  value: string;
  describedBy?: string;
  description?: string;
  placeholder?: string;
  rejected?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  apiKeyHelp?: { url: string; label: string; hint?: string };
  disableMismatchDetection?: boolean;
  onChange: (normalizedValue: string) => void;
  onSubmit: () => void;
  onSwitchProvider?: (targetAdapterType: ProviderAuthAdapterType) => void;
  availableAdapterTypes?: ReadonlySet<string>;
}) {
  const mismatchedProvider = disableMismatchDetection
    ? null
    : detectMismatchedApiKeyProvider(value, adapterType);
  const canSwitch = Boolean(
    mismatchedProvider &&
      onSwitchProvider &&
      (!availableAdapterTypes || availableAdapterTypes.has(mismatchedProvider.targetAdapterType)),
  );
  const apiKeysHelp = apiKeyHelpOverride
    ?? (rejected ? providerApiKeysHelp(adapterType) : null);
  const article =
    mismatchedProvider?.detectedLabel === "Anthropic" ||
    mismatchedProvider?.detectedLabel === "OpenAI" ||
    mismatchedProvider?.detectedLabel === "xAI" ||
    mismatchedProvider?.detectedLabel === "Antigravity"
      ? "an"
      : "a";

  return (
    <div className="flex flex-col gap-2">
      <OnboardingCardField
        label="API key"
        describedBy={describedBy}
        description={description}
        placeholder={placeholder}
        className={cn(ANALYTICS_MASK_CLASS, ANALYTICS_NO_CAPTURE_CLASS)}
        masked
        autoFocus={autoFocus}
        disabled={disabled}
        value={value}
        onChange={(next) => onChange(normalizeApiKeyInput(next))}
        onSubmit={onSubmit}
      />
      {mismatchedProvider && (
        <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 text-xs text-muted-foreground">
          <span>
            That looks like {article} {mismatchedProvider.detectedLabel} API key.
            {availableAdapterTypes && !availableAdapterTypes.has(mismatchedProvider.targetAdapterType)
              ? ` ${mismatchedProvider.detectedLabel} is not available on this instance.`
              : null}
          </span>
          {canSwitch && (
            <button
              type="button"
              disabled={disabled}
              className="font-medium text-foreground underline underline-offset-2"
              onClick={() => onSwitchProvider!(mismatchedProvider.targetAdapterType)}
            >
              Switch to {mismatchedProvider.detectedLabel}
            </button>
          )}
        </p>
      )}
      {apiKeysHelp && (
        <p role="status" className="px-2 text-xs text-muted-foreground">
          {apiKeysHelp.hint ? <>{apiKeysHelp.hint} </> : null}
          <a
            href={apiKeysHelp.url}
            target="_blank"
            rel="noreferrer noopener"
            className="font-medium text-foreground underline underline-offset-2"
          >
            {apiKeyHelpOverride ? "Get key ↗" : `Open ${apiKeysHelp.label}`}
          </a>
        </p>
      )}
    </div>
  );
}
