import { lazy, Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { History } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { PageSkeleton } from "@/components/PageSkeleton";
import { PageTabBar } from "@/components/PageTabBar";
import { Tabs } from "@/components/ui/tabs";
import { useBreadcrumbs } from "@/context/BreadcrumbContext";
import { useCompany } from "@/context/CompanyContext";
import { useNavigate, useSearchParams } from "@/lib/router";
import type { AuditFeedMode } from "./AuditFeed";
import {
  AUDIT_SECTIONS,
  auditScopeFromSearchParams,
  auditSectionHref,
  type AuditSection,
} from "./audit-navigation";

// Every section is a peer route of its own (/activity/<section>), so each
// stays a lazy chunk: a route downloads only the section it renders instead
// of carrying all five sibling sections' closures (the AuditFeed/MarkdownBody
// and Costs stacks alone are ~450 KB decoded) on every activity URL.
const AuditFeed = lazy(() => import("./AuditFeed").then((module) => ({ default: module.AuditFeed })));
const AuditRuns = lazy(() => import("./AuditRuns").then((module) => ({ default: module.AuditRuns })));
const AgentCommentary = lazy(() => import("./AgentCommentary").then((module) => ({ default: module.AgentCommentary })));
const RoutineAuditActivity = lazy(() => import("./RoutineAuditActivity").then((module) => ({ default: module.RoutineAuditActivity })));
const Costs = lazy(() => import("@/pages/Costs").then((module) => ({ default: module.Costs })));
const Timeline = lazy(() => import("@/pages/Timeline").then((module) => ({ default: module.Timeline })));

export function AuditHub({ section }: { section: AuditSection }) {
  const navigate = useNavigate();
  const { selectedCompanyId } = useCompany();
  const { setBreadcrumbs } = useBreadcrumbs();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchKey = searchParams.toString();
  const scope = useMemo(() => auditScopeFromSearchParams(new URLSearchParams(searchKey)), [searchKey]);
  const lockedEntity = useMemo(
    () => (scope.entityType && scope.entityId ? { type: scope.entityType, id: scope.entityId } : undefined),
    [scope.entityId, scope.entityType],
  );
  const mode: AuditFeedMode = scope.mode === "agents" ? "agents" : "all";
  const routineId = scope.entityType === "routine" ? scope.entityId ?? undefined : undefined;
  const actionParam = searchParams.get("action");
  const actionDomain = [
    "issue.",
    "agent.",
    "heartbeat.",
    "approval.",
    "project.",
    "goal.",
    "tool_",
    "cost.",
    "company.",
  ].includes(actionParam ?? "") ? actionParam! : "__all";

  useEffect(() => {
    const current = AUDIT_SECTIONS.find((candidate) => candidate.value === section);
    setBreadcrumbs([
      { label: "Audit", href: section === "activity" ? undefined : "/activity" },
      ...(section === "activity" || !current ? [] : [{ label: current.label }]),
    ]);
  }, [section, setBreadcrumbs]);

  const handleModeChange = useCallback(
    (next: AuditFeedMode) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current);
          if (next === "agents") params.set("mode", "agents");
          else params.delete("mode");
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleActionDomainChange = useCallback(
    (next: string) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current);
          if (next === "__all") params.delete("action");
          else params.set("action", next);
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleEntityTypeChange = useCallback((next: string) => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current);
      if (next === "__all") params.delete("entityType");
      else params.set("entityType", next);
      params.delete("entityId");
      return params;
    }, { replace: true });
  }, [setSearchParams]);

  const handleClearFilters = useCallback(() => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current);
      params.delete("action");
      params.delete("entityType");
      params.delete("entityId");
      return params;
    }, { replace: true });
  }, [setSearchParams]);

  // A pointer press can deliver the selection twice (pointerdown plus the
  // focus that follows in the same task); the prop only changes after a
  // re-render, so the guard tracks the selection synchronously.
  const sectionRef = useRef(section);
  sectionRef.current = section;
  const handleSectionChange = useCallback(
    (value: string) => {
      const next = value as AuditSection;
      if (next === sectionRef.current) return;
      sectionRef.current = next;
      navigate(auditSectionHref(next, scope));
    },
    [navigate, scope],
  );

  if (!selectedCompanyId) {
    return <EmptyState icon={History} message="Select an organization to view Audit." />;
  }

  return (
    <div className="min-w-0 max-w-full space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">Audit</h1>
      </div>

      <Tabs
        value={section}
        onValueChange={handleSectionChange}
      >
        <PageTabBar items={AUDIT_SECTIONS} value={section} onValueChange={handleSectionChange} align="start" />
      </Tabs>

      <Suspense
        fallback={
          <PageSkeleton variant={section === "costs" || section === "budgets" ? "costs" : "list"} />
        }
      >
        {section === "commentary" ? (
          <AgentCommentary key={selectedCompanyId} companyId={selectedCompanyId} />
        ) : section === "activity" && routineId ? (
          <RoutineAuditActivity companyId={selectedCompanyId} routineId={routineId} />
        ) : section === "activity" ? (
          <AuditFeed
            companyId={selectedCompanyId}
            hideHeader
            mode={mode}
            onModeChange={handleModeChange}
            actionDomain={actionDomain}
            onActionDomainChange={handleActionDomainChange}
            entityType={scope.entityType ?? "__all"}
            onEntityTypeChange={handleEntityTypeChange}
            onClearFilters={handleClearFilters}
            lockedAgentId={scope.agentId ?? undefined}
            lockedRunId={scope.runId ?? undefined}
            lockedEntity={lockedEntity}
          />
        ) : section === "runs" ? (
          <AuditRuns companyId={selectedCompanyId} routineId={routineId} />
        ) : section === "timeline" ? (
          <Timeline embedded />
        ) : (
          <Costs
            embedded
            initialTab={section === "budgets" ? "budgets" : "overview"}
            lockTab={section === "budgets"}
            hideBudgetsTab={section !== "budgets"}
          />
        )}
      </Suspense>
    </div>
  );
}
