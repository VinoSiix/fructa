import { ADAPTER_AUTH_MISSING_CHECK_CODE, type AdapterEnvironmentTestResult } from "@fructa/shared";

export const ONBOARDING_CONNECTION_TEST_TIMEOUT_MS = 10_000;

/**
 * Whether an adapter environment test result blocks creating the onboarding
 * agent. True on `status === "fail"` and on `warn`/`pass` results carrying
 * `ADAPTER_AUTH_MISSING_CHECK_CODE`.
 */
export function blocksAgentCreate(result: AdapterEnvironmentTestResult): boolean {
  if (result.status === "fail") return true;
  return result.checks.some((check) => check.code === ADAPTER_AUTH_MISSING_CHECK_CODE);
}

/** Bound the entire check, including environment preparation and response parsing. */
export function onboardingConnectionTimeoutMessage(hintUrl?: string | null): string {
  const url = hintUrl?.trim();
  return url
    ? `The connection test took too long. Is your local model server running at ${url}? Start it, then try connecting again.`
    : "The connection test took too long. Check that the model provider or local model server is running and reachable, then try connecting again.";
}

export async function runOnboardingConnectionTest<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  options?: { hintUrl?: string | null },
): Promise<T> {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      const error = new Error(onboardingConnectionTimeoutMessage(options?.hintUrl));
      reject(error);
      controller.abort(error);
    }, ONBOARDING_CONNECTION_TEST_TIMEOUT_MS);
  });
  try {
    return await Promise.race([operation(controller.signal), deadline]);
  } finally {
    clearTimeout(timeout);
  }
}
