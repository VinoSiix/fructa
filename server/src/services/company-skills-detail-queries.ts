import { and, eq, ne, sql, type SQL } from "drizzle-orm";
import { agents, companySkills, type Db } from "@fructa/db";
import { normalizeAgentUrlKey } from "@fructa/shared";

export type SkillDetailQueryDb = Pick<Db, "select">;

export interface SkillUsageAgentRow {
  id: string;
  name: string;
  urlKey: string;
  adapterType: string;
  adapterConfig: { fructaSkillSync: unknown };
}

/**
 * Lightweight company-scoped agent projection for skill usage lookups.
 *
 * Replaces `agentService(db).list(companyId)` inside `companySkillService.usage()`,
 * which previously ran a company-wide monthly `cost_events` aggregation CTE and
 * fetched full `adapterConfig`/`runtimeConfig`/`metadata` JSONB blobs for every
 * agent just to read `adapterConfig->'fructaSkillSync'`.
 */
export async function listSkillUsageAgentRows(
  database: SkillDetailQueryDb,
  companyId: string,
): Promise<SkillUsageAgentRow[]> {
  const rows = await database
    .select({
      id: agents.id,
      name: agents.name,
      adapterType: agents.adapterType,
      fructaSkillSync: sql<unknown>`${agents.adapterConfig}->'fructaSkillSync'`,
    })
    .from(agents)
    .where(
      and(
        eq(agents.companyId, companyId),
        ne(agents.status, "terminated"),
        sql`jsonb_typeof(${agents.adapterConfig}->'fructaSkillSync') = 'object'`,
      ),
    );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    urlKey: normalizeAgentUrlKey(row.name) ?? row.id,
    adapterType: row.adapterType,
    adapterConfig: { fructaSkillSync: row.fructaSkillSync },
  }));
}

/**
 * Minimal existence check for a visible company skill without selecting
 * `markdown`, `fileInventory`, `metadata`, or enriching `folderPath`.
 */
export async function skillExistsForCompany(
  database: SkillDetailQueryDb,
  companyId: string,
  skillId: string,
  visibilityCondition?: SQL,
): Promise<boolean> {
  const [row] = await database
    .select({ id: companySkills.id })
    .from(companySkills)
    .where(
      and(
        eq(companySkills.companyId, companyId),
        eq(companySkills.id, skillId),
        visibilityCondition,
      ),
    )
    .limit(1);
  return Boolean(row);
}
