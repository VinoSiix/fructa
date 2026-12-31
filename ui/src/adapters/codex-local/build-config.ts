import type { CreateConfigValues } from "@fructa/adapter-utils";
import { buildCodexLocalConfig } from "@fructa/adapter-codex-local/ui";

export function buildCodexRunnerConfig(values: CreateConfigValues): Record<string, unknown> {
  const config = buildCodexLocalConfig(values);
  if (values.codexLegacySandboxBypass !== undefined) {
    config.dangerouslyBypassApprovalsAndSandbox = values.codexLegacySandboxBypass;
  } else if (values.runner !== "legacy") {
    delete config.dangerouslyBypassApprovalsAndSandbox;
  }
  return {
    ...config,
    ...(values.codexPermissionMode !== undefined ? { codexPermissionMode: values.codexPermissionMode } : {}),
    ...(values.fructaRunnerLifecycleMode !== undefined ? { lifecycleMode: values.fructaRunnerLifecycleMode } : {}),
    ...(values.fructaRunnerIdleTimeoutMs !== undefined ? { idleTimeoutMs: values.fructaRunnerIdleTimeoutMs } : {}),
  };
}
