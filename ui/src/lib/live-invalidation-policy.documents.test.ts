// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  INITIAL_HEALTHY_OPEN_FRESH_MS,
  shouldReconcileOnInitialHealthyOpen,
} from "./live-invalidation-policy";
import { queryKeys } from "./queryKeys";

const COMPANY_ID = "company-1";
const ISSUE_ID = "issue-1";
const NOW = 1_700_000_000_000;
const FRESH_AT = NOW - 1_500;

const planKey = [...queryKeys.issues.documents(ISSUE_ID), "plan"];

describe("shouldReconcileOnInitialHealthyOpen for issue document reads", () => {
  it("skips fresh document list and plan queries seeded by the current page load", () => {
    expect(
      shouldReconcileOnInitialHealthyOpen(
        COMPANY_ID,
        {
          queryKey: queryKeys.issues.documents(ISSUE_ID),
          state: { data: [], dataUpdatedAt: FRESH_AT, fetchStatus: "idle" },
        },
        { now: NOW },
      ),
    ).toBe(false);

    expect(
      shouldReconcileOnInitialHealthyOpen(
        COMPANY_ID,
        { queryKey: planKey, state: { data: null, dataUpdatedAt: FRESH_AT, fetchStatus: "idle" } },
        { now: NOW },
      ),
    ).toBe(false);
  });

  it("still reconciles stale, restored, and fetching document queries on initial healthy open", () => {
    expect(
      shouldReconcileOnInitialHealthyOpen(
        COMPANY_ID,
        {
          queryKey: planKey,
          state: { data: null, dataUpdatedAt: NOW - INITIAL_HEALTHY_OPEN_FRESH_MS, fetchStatus: "idle" },
        },
        { now: NOW },
      ),
    ).toBe(true);

    expect(
      shouldReconcileOnInitialHealthyOpen(
        COMPANY_ID,
        { queryKey: planKey, state: { data: null, dataUpdatedAt: FRESH_AT, fetchStatus: "idle" } },
        { now: NOW, isRestoredSavedRead: true },
      ),
    ).toBe(true);

    expect(
      shouldReconcileOnInitialHealthyOpen(
        COMPANY_ID,
        { queryKey: planKey, state: { data: null, dataUpdatedAt: FRESH_AT, fetchStatus: "fetching" } },
        { now: NOW },
      ),
    ).toBe(false);
  });
});