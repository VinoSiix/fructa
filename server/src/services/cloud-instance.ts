import { createHash, timingSafeEqual } from "node:crypto";
import type { ManagedExperimentalFeatureKey } from "@fructa/shared";

const CLOUD_STAGING_EXPERIMENTAL_KEYS: ReadonlySet<string> = new Set([
  "autoRestartDevServerWhenIdle",
  "enableAgentChat",
  "enableBetaSkills",
  "enableBuiltInAgents",
  "enableArtifactsV1",
  "enableChatConnectors",
  "enableClassicTaskInterface",
  "enableCodeMode",
  "enableCombinedInboxTasks",
  "enableConferenceRoomChat",
  "enableDecisions",
  "enableEnvironments",
  "enableExperimentalFileViewer",
  "enableExternalObjects",
  "enableFastResponses",
  "enableFirstTaskPlanProposal",
  "enableCloudTrialInference",
  "enableGoogleWorkspaceConnector",
  "enableDreamdataConnector",
  "enableGoogleWorkspaceSelfManagedConnector",
  "enableAwsConnector",
  "enableGoalsSidebarLink",
  "enableGrokBot",
  "enableInteractiveDecisionViews",
  "enableIsolatedWorkspaces",
  "enableIsolatedWorkspacesByDefault",
  "enableIssuePlanDecompositions",
  "enableMemoryConnectors",
  "enableMuse",
  "enableNativeRunner",
  "enableOpenAiDot",
  "enableFructaDeveloperMode",
  "enableRecords",
  "enableResponsibilities",
  "enableServerInfoDebugView",
  "enableSimplifiedEnglishInteractions",
  "enableSmokeLab",
  "enableStatusCards",
  "enableStreamlinedUi",
  "enableSummaries",
  "enableWorktreeRunExecution",
] satisfies ManagedExperimentalFeatureKey[]);

export function isCloudStagingExperimentalSetting(key: string): boolean {
  return CLOUD_STAGING_EXPERIMENTAL_KEYS.has(key);
}

export type CloudInstanceEnv = Record<string, string | undefined>;

export type CloudStackContext = {
  stackId: string | null;
  stackSlug: string | null;
  accountGroupId: string | null;
  primaryHost: string | null;
  cloudOrigin: string | null;
};

function normalizeOptionalEnvValue(value: string | undefined): string | null {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

/**
 * The canonical Fructa Cloud instance predicate.
 *
 * The tenant token is the signal injected on live cloud stacks. The managed
 * config document is the legacy/bootstrap signal used by managed feature and
 * plugin floors. Their union is intentionally monotonic: either prior signal
 * keeps every restrictive cloud floor enabled.
 */
export function isCloudManagedInstance(
  env: CloudInstanceEnv = process.env,
): boolean {
  return (
    normalizeOptionalEnvValue(env.FRUCTA_CLOUD_TENANT_SERVER_TOKEN) !== null ||
    normalizeOptionalEnvValue(env.FRUCTA_CLOUD_TENANT_STACK_TOKEN) !== null ||
    env.FRUCTA_MANAGED_CONFIG !== undefined
  );
}

/** Header carrying the shared tenant server token (`FRUCTA_CLOUD_TENANT_SERVER_TOKEN`). */
export const CLOUD_TENANT_SERVER_TOKEN_HEADER = "x-fructa-cloud-tenant-token";
/**
 * Header carrying this instance's per-workspace server credential
 * (`FRUCTA_CLOUD_TENANT_STACK_TOKEN`). Unlike the shared token, Fructa
 * Cloud issues a distinct value to each workspace, so it only ever vouches
 * for requests about this workspace.
 */
export const CLOUD_TENANT_STACK_TOKEN_HEADER = "x-fructa-cloud-tenant-stack-token";

export type CloudTenantCredential = "workspace" | "shared";

function constantTimeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

/**
 * Which server credential Fructa Cloud presented on a trusted-header
 * request, or null. Each header is compared only with its own variable: the
 * per-workspace credential on its own header, the shared one on the existing
 * header. Accepting both lets Cloud roll the per-workspace credential out,
 * and later replace the shared value with this workspace's own value,
 * without a window where proxied requests fail.
 */
export function presentedCloudTenantCredential(
  header: (name: string) => string | undefined,
  env: CloudInstanceEnv = process.env,
): CloudTenantCredential | null {
  const matches = (name: string, expected: string | undefined) => {
    const configured = expected?.trim();
    const presented = header(name)?.trim();
    return !!configured && !!presented && constantTimeEqual(presented, configured);
  };
  if (matches(CLOUD_TENANT_STACK_TOKEN_HEADER, env.FRUCTA_CLOUD_TENANT_STACK_TOKEN)) return "workspace";
  if (matches(CLOUD_TENANT_SERVER_TOKEN_HEADER, env.FRUCTA_CLOUD_TENANT_SERVER_TOKEN)) return "shared";
  return null;
}

/**
 * Whether trusted headers naming `stackId` may be accepted with `credential`.
 * Trusted headers only ever describe this workspace: the per-workspace
 * credential requires a configured `FRUCTA_CLOUD_STACK_ID` and an exact
 * match, and the shared one must match it whenever it is configured.
 */
export function cloudTenantStackIdAccepted(
  credential: CloudTenantCredential,
  stackId: string,
  env: CloudInstanceEnv = process.env,
): boolean {
  const configuredStackId = normalizeOptionalEnvValue(env.FRUCTA_CLOUD_STACK_ID);
  if (configuredStackId === null) return credential === "shared";
  return stackId === configuredStackId;
}

/**
 * Credential headers for this instance's server-to-server calls to Fructa
 * Cloud, or null when none is configured. Both values are presented when both
 * are configured so the call authenticates against Cloud deployments that
 * only know one of them; Cloud checks the per-workspace value against the
 * `x-fructa-cloud-stack-id` the caller sends.
 */
export function cloudTenantServerCallHeaders(
  env: CloudInstanceEnv = process.env,
): Record<string, string> | null {
  const sharedToken = normalizeOptionalEnvValue(env.FRUCTA_CLOUD_TENANT_SERVER_TOKEN);
  const stackToken = normalizeOptionalEnvValue(env.FRUCTA_CLOUD_TENANT_STACK_TOKEN);
  const bearer = sharedToken ?? stackToken;
  if (!bearer) return null;
  return {
    authorization: `Bearer ${bearer}`,
    ...(stackToken ? { [CLOUD_TENANT_STACK_TOKEN_HEADER]: stackToken } : {}),
  };
}

export function isCloudStagingInstance(env: CloudInstanceEnv = process.env): boolean {
  const host = normalizeOptionalEnvValue(env.FRUCTA_PRIMARY_HOST);
  return isCloudManagedInstance(env) && host !== null && /^[a-z0-9-]+\.staging\.fructa\.app$/i.test(host);
}

/**
 * Public stack metadata injected by the Fructa Cloud provisioner.
 *
 * A managed signal can exist briefly before every metadata value is available,
 * so absent or blank values are represented as null rather than making health
 * checks fail. Self-hosted instances never expose a stack context.
 */
export function getCloudStackContext(
  env: CloudInstanceEnv = process.env,
): CloudStackContext | null {
  if (!isCloudManagedInstance(env)) return null;

  return {
    stackId: normalizeOptionalEnvValue(env.FRUCTA_CLOUD_STACK_ID),
    stackSlug: normalizeOptionalEnvValue(env.FRUCTA_STACK_SLUG),
    accountGroupId: normalizeOptionalEnvValue(env.FRUCTA_CLOUD_ACCOUNT_GROUP_ID),
    primaryHost: normalizeOptionalEnvValue(env.FRUCTA_PRIMARY_HOST),
    cloudOrigin: normalizeOptionalEnvValue(env.FRUCTA_CLOUD_API_ORIGIN),
  };
}

/**
 * The Cloud-pinned primary company id for a stack: the deterministic
 * v5-style UUID the trusted-header lane seeds and every Cloud surface pins.
 * The derivation is frozen — seeded companies fructa-wide already carry
 * these ids. middleware/auth.ts delegates here; this is the one definition.
 */
export function cloudTenantPrimaryCompanyId(stackId: string): string {
  const bytes = createHash("sha256").update(`fructa-cloud-tenant-company:${stackId}`).digest();
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
