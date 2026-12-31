// @vitest-environment jsdom

import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuditHub } from "./AuditHub";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

// Each section module is mocked with a marker; the factory runs only when
// AuditHub's lazy() actually imports that section, so the recorded set is the
// route's real module fan-out. Specifiers mirror AuditHub's own imports. The
// Timeline factory stays gated so the Suspense fallback is observable before
// the section arrives.
const importedSections = vi.hoisted(() => new Set<string>());
// Promise.withResolvers is ES2024; ui tsconfig lib is ES2023, so the executor form stays.
const timelineGate = vi.hoisted(() => {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release: () => release() };
});

vi.mock("@/pages/Timeline", async () => {
  importedSections.add("Timeline");
  await timelineGate.promise;
  return { Timeline: () => <div data-testid="section-timeline" /> };
});
vi.mock("./AuditFeed", () => {
  importedSections.add("AuditFeed");
  return { AuditFeed: () => <div data-testid="section-feed" /> };
});
vi.mock("./AuditRuns", () => {
  importedSections.add("AuditRuns");
  return { AuditRuns: () => <div data-testid="section-runs" /> };
});
vi.mock("./AgentCommentary", () => {
  importedSections.add("AgentCommentary");
  return { AgentCommentary: () => <div data-testid="section-commentary" /> };
});
vi.mock("./RoutineAuditActivity", () => {
  importedSections.add("RoutineAuditActivity");
  return { RoutineAuditActivity: () => <div data-testid="section-routine" /> };
});
vi.mock("@/pages/Costs", () => {
  importedSections.add("Costs");
  return { Costs: () => <div data-testid="section-costs" /> };
});

const navigateMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/router", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => navigateMock,
  useSearchParams: () => [new URLSearchParams(), vi.fn()] as const,
}));
vi.mock("@/context/CompanyContext", () => ({
  useCompany: () => ({
    selectedCompanyId: "company-1",
    selectedCompany: { id: "company-1", name: "Acme", issuePrefix: "ACM" },
  }),
}));
vi.mock("@/context/BreadcrumbContext", () => ({
  useBreadcrumbs: () => ({ setBreadcrumbs: vi.fn() }),
}));
vi.mock("@/context/SidebarContext", () => ({
  useSidebar: () => ({ isMobile: false }),
}));

async function act(callback: () => void | Promise<void>) {
  let result: void | Promise<void> = undefined;
  flushSync(() => {
    result = callback();
  });
  await result;
}

describe("AuditHub lazy sections", () => {
  let container: HTMLDivElement;
  let root: Root | null;

  beforeEach(() => {
    importedSections.clear();
    navigateMock.mockReset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    if (root) {
      await act(() => {
        root?.unmount();
      });
    }
    root = null;
    container.remove();
  });

  it("imports only the rendered section's module on mount", async () => {
    await act(() => {
      root!.render(<AuditHub section="runs" />);
    });
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="section-runs"]')).not.toBeNull();
    });

    expect(importedSections).toEqual(new Set(["AuditRuns"]));
  });

  it("shows the skeleton fallback while the section chunk loads, then the section arrives", async () => {
    await act(() => {
      root!.render(<AuditHub section="timeline" />);
    });
    await vi.waitFor(() => {
      expect(importedSections.has("Timeline")).toBe(true);
    });

    // The import started but the gated factory has not resolved: the skeleton
    // fallback stands in for the section and no section marker exists yet.
    expect(container.querySelector('[data-testid="section-timeline"]')).toBeNull();
    expect(container.querySelector('[data-slot="skeleton"]')).not.toBeNull();
    expect(importedSections).toEqual(new Set(["Timeline"]));

    await act(() => {
      timelineGate.release();
    });
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="section-timeline"]')).not.toBeNull();
    });

    expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
    // Sibling sections were never imported.
    expect(importedSections).toEqual(new Set(["Timeline"]));
  });

  it("imports each newly selected section on tab switch without the siblings", async () => {
    await act(() => {
      root!.render(<AuditHub section="budgets" />);
    });
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="section-costs"]')).not.toBeNull();
    });

    expect(importedSections).toEqual(new Set(["Costs"]));
  });
});