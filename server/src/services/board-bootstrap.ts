import type { Db } from "@fructa/db";
import type { BoardBootstrap } from "@fructa/shared";
import { boardAuthService } from "./board-auth.js";
import { companyService } from "./companies.js";
import { workspacePreferenceService } from "./workspace-preferences.js";

/** The local-trusted implicit board can enter every company (`hasCompanyAccess`). */
export async function loadLocalBoardBootstrap(db: Db, principal: {
  userId: string;
  isInstanceAdmin?: boolean;
}): Promise<BoardBootstrap> {
  const [companies, workspacePreference] = await Promise.all([
    companyService(db).list(),
    workspacePreferenceService(db).get(principal.userId),
  ]);
  return {
    userId: principal.userId,
    companies,
    boardAccess: {
      userId: principal.userId,
      isInstanceAdmin: principal.isInstanceAdmin ?? true,
      companyIds: companies.map((company) => company.id),
    },
    workspacePreference,
  };
}

/** The actor has already authenticated and resolved current company authority. */
export async function loadBoardBootstrap(db: Db, principal: {
  userId: string;
  companyIds: readonly string[];
  isInstanceAdmin?: boolean;
}): Promise<BoardBootstrap> {
  const accessibleIds = [...new Set(principal.companyIds)];
  const [companies, access, workspacePreference] = await Promise.all([
    accessibleIds.length > 0 ? companyService(db).listByIds(accessibleIds) : Promise.resolve([]),
    typeof principal.isInstanceAdmin === "boolean"
      ? Promise.resolve({
          isInstanceAdmin: principal.isInstanceAdmin,
          companyIds: accessibleIds,
        })
      : boardAuthService(db).resolveBoardAccess(principal.userId),
    workspacePreferenceService(db).get(principal.userId),
  ]);
  const accessible = new Set(accessibleIds);
  return {
    userId: principal.userId,
    // Match /companies?scope=accessible: directory visibility through instance
    // admin alone does not grant entry to a company's inbox or tasks.
    companies: companies.filter((company) => accessible.has(company.id)),
    boardAccess: {
      userId: principal.userId,
      isInstanceAdmin: access.isInstanceAdmin,
      companyIds: access.companyIds,
    },
    workspacePreference,
  };
}
