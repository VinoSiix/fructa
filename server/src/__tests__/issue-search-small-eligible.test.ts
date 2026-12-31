import { randomUUID } from "node:crypto";
import { companies, issueComments, issues } from "@fructa/db";
import { expect, it } from "vitest";
import { issueService } from "../services/issues.js";
import { captureClientQueries } from "./helpers/query-plan.js";
import { describeEmbeddedPostgres, useEmbeddedPostgres } from "./helpers/route-test-harness.js";

const DIRECT_TIER_QUERY = /^\s*WITH\s+scored\s+AS\s+MATERIALIZED\b/i;

describeEmbeddedPostgres("issue list search small-eligible fast path", () => {
  const ctx = useEmbeddedPostgres("issue-search-small-eligible-");

  async function seedSearchCompany() {
    const companyId = randomUUID();
    await ctx.db.insert(companies).values({ id: companyId, name: "Search Fast Co", issuePrefix: "SFST" });
    const ids: Record<string, string> = {};
    const baseTime = new Date(Date.UTC(2026, 0, 10, 12, 0, 0));
    const seedIssue = async (
      key: string,
      // `title` is the only issues column that is NOT NULL with no default and is
      // not fixed below, so the seed overrides must supply it; everything else is
      // optional. Requiring it keeps the spread from typing title as
      // `string | undefined`, which defeated `.values()` overload resolution.
      values: Partial<typeof issues.$inferInsert> & Pick<typeof issues.$inferInsert, "title">,
    ) => {
      const id = randomUUID();
      ids[key] = id;
      await ctx.db.insert(issues).values({
        id,
        companyId,
        identifier: `SFST-${Object.keys(ids).length}`,
        status: "todo",
        createdAt: baseTime,
        updatedAt: baseTime,
        ...values,
      });
      return id;
    };
    await seedIssue("title", { title: "needle in title" });
    await seedIssue("description", { title: "unrelated title", description: "contains needle in description" });
    const commentIssueId = await seedIssue("comment", { title: "comment only match" });
    await ctx.db.insert(issueComments).values({
      companyId,
      issueId: commentIssueId,
      body: "needle mentioned in a comment",
      createdAt: baseTime,
      updatedAt: baseTime,
    });
    return { companyId, ids };
  }

  it("skips direct score tiers when the eligible set fits the page window and matches full search", async () => {
    const { companyId, ids } = await seedSearchCompany();
    const svc = issueService(ctx.db);

    const captured = await captureClientQueries(ctx.db, () =>
      svc.list(companyId, { q: "needle", limit: 50 }),
    );
    const resultIds = captured.result.map((row) => row.id);
    expect(new Set(resultIds)).toEqual(new Set([ids.title, ids.description, ids.comment]));
    expect(resultIds[0]).toBe(ids.title);
    expect(captured.queries.some((query) => DIRECT_TIER_QUERY.test(query.query))).toBe(false);
    expect(captured.queries.filter((query) => /literal_candidates/i.test(query.query))).toHaveLength(1);
    // One bounded eligibility probe (window + 1) precedes the full search.
    expect(captured.queries.some((query) =>
      /SELECT "issues"\."id"\s+FROM "issues"/i.test(query.query) && query.params.includes(51),
    )).toBe(true);

    // Offset paging still returns the same slice as the full page selection.
    const paged = await svc.list(companyId, { q: "needle", limit: 2, offset: 1 });
    expect(paged.map((row) => row.id)).toEqual(resultIds.slice(1));

    // Multi-token queries take the same small-eligible path with identical matches.
    const multi = await captureClientQueries(ctx.db, () =>
      svc.list(companyId, { q: "needle in", limit: 50 }),
    );
    expect(new Set(multi.result.map((row) => row.id))).toEqual(new Set(resultIds));
    expect(multi.queries.some((query) => DIRECT_TIER_QUERY.test(query.query))).toBe(false);
  });

  it("keeps direct tiers when the eligible set exceeds the page window", async () => {
    const companyId = randomUUID();
    await ctx.db.insert(companies).values({ id: companyId, name: "Search Large Co", issuePrefix: "SLRG" });
    const baseTime = new Date(Date.UTC(2026, 0, 11, 12, 0, 0));
    for (let index = 0; index < 4; index += 1) {
      await ctx.db.insert(issues).values({
        id: randomUUID(),
        companyId,
        identifier: `SLRG-${index + 1}`,
        title: `needle task ${index + 1}`,
        status: "todo",
        createdAt: baseTime,
        updatedAt: new Date(baseTime.getTime() + index * 60_000),
      });
    }
    const captured = await captureClientQueries(ctx.db, () =>
      issueService(ctx.db).list(companyId, { q: "needle", limit: 2 }),
    );
    expect(captured.result).toHaveLength(2);
    expect(captured.queries.some((query) => DIRECT_TIER_QUERY.test(query.query))).toBe(true);
    expect(captured.queries.some((query) => /literal_candidates/i.test(query.query))).toBe(false);
  });
});
