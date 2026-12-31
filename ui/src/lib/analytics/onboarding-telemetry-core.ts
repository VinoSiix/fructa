// Onboarding telemetry core: the delivery layer every onboarding capture
// shares - the test-injectable sender, monotonic occurredAt stamping, and
// the cancelable CustomEvent bridge with its server POST / posthog-js
// fallback - plus the workspace-arrival report the agentless-onboarding
// hook fires from the dashboard.
//
// Split out of onboarding-analytics.ts so the dashboard-static hook carries
// only this core instead of the full wizard-funnel surface. The wizard
// modules keep importing onboarding-analytics.ts, whose captures build on
// this core.
import {
  ONBOARDING_TELEMETRY_EVENTS,
  onboardingTelemetryEventToPostHogProperties,
  type OnboardingTelemetryEventInput,
  type OnboardingWorkspaceSkipReason,
} from "@fructa/shared";
import { captureProductAnalyticsEvent } from "./product-analytics";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OnboardingTelemetrySender = (payload: OnboardingTelemetryEventInput) => void;

function fallbackToBrowserAnalytics(payload: OnboardingTelemetryEventInput): void {
  const props = onboardingTelemetryEventToPostHogProperties(payload);
  const stringProps: Record<string, string> = {};
  for (const [key, value] of Object.entries(props)) {
    stringProps[key] = String(value);
  }
  captureProductAnalyticsEvent(payload.event, stringProps);
}

function defaultSendOnboardingTelemetry(payload: OnboardingTelemetryEventInput): void {
  if (typeof window !== "undefined" && typeof CustomEvent === "function") {
    try {
      const properties = onboardingTelemetryEventToPostHogProperties(payload);
      const event = new CustomEvent("fructa:onboarding-telemetry", {
        detail: {
          event: payload.event,
          ...(payload.companyId ? { companyId: payload.companyId } : {}),
          properties,
          ...(payload.occurredAt ? { occurredAt: payload.occurredAt } : {}),
        },
        cancelable: true,
      });
      window.dispatchEvent(event);
      if (event.defaultPrevented) return;
    } catch {
      // Best-effort bridge dispatch must never interrupt onboarding.
    }
  }
  if (typeof fetch !== "function") return;
  try {
    void fetch("/api/onboarding/telemetry", {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then((res) => {
        // Only fall back to browser posthog-js when the server explicitly
        // reports direct server-side delivery is inactive (e.g.
        // FRUCTA_POSTHOG_DIRECT=0 with browser analytics enabled).
        if (res.ok && res.headers.get("X-Fructa-Telemetry-Delivered") === "0") {
          fallbackToBrowserAnalytics(payload);
        }
      })
      .catch(() => {
        // Best-effort analytics must never interrupt onboarding.
      });
  } catch {
    // Best-effort analytics must never interrupt onboarding.
  }
}

let sender: OnboardingTelemetrySender = defaultSendOnboardingTelemetry;
let lastOccurredAtMs = 0;

function nextMonotonicOccurredAt(): string {
  const nextMs = Math.max(Date.now(), lastOccurredAtMs + 1);
  lastOccurredAtMs = nextMs;
  return new Date(nextMs).toISOString();
}

export function setOnboardingTelemetrySenderForTest(next: OnboardingTelemetrySender): void {
  sender = next;
}

export function resetOnboardingTelemetryForTest(): void {
  sender = defaultSendOnboardingTelemetry;
  lastOccurredAtMs = 0;
}

export function sendEvent(payload: OnboardingTelemetryEventInput): void {
  sender({
    ...payload,
    occurredAt: payload.occurredAt ?? nextMonotonicOccurredAt(),
  });
}

export function normalizeCompanyId(value?: string | null): string | undefined {
  const trimmed = value?.trim();
  return trimmed && UUID_RE.test(trimmed) ? trimmed : undefined;
}

export function captureOnboardingWorkspaceLoaded(input: {
  companyId?: string | null;
  hasCompany: boolean;
  hasAgent: boolean;
  willAutoOpen: boolean;
  skipReason?: OnboardingWorkspaceSkipReason;
  isMobile?: boolean;
}): void {
  const companyId = normalizeCompanyId(input.companyId);
  sendEvent({
    event: ONBOARDING_TELEMETRY_EVENTS.workspaceLoaded,
    ...(companyId ? { companyId } : {}),
    hasCompany: input.hasCompany,
    hasAgent: input.hasAgent,
    willAutoOpen: input.willAutoOpen,
    ...(input.skipReason ? { skipReason: input.skipReason } : {}),
    ...(typeof input.isMobile === "boolean" ? { isMobile: input.isMobile } : {}),
  });
}