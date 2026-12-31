import { useMemo } from "react";
import { useCompany } from "@/context/CompanyContext";
import { parseDashboardDemoPersona } from "@/lib/dashboard-demo-personas";

/** The demo person the selected organization stands for, for the Outline's person header; null outside the comparison. */
export function useDashboardDemoPerson() {
  const { selectedCompany } = useCompany();
  return useMemo(() => parseDashboardDemoPersona(selectedCompany?.description), [selectedCompany?.description]);
}
