import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { eq } from "drizzle-orm";
import { authUsers, companies, companyMemberships, instanceUserRoles, userWorkspacePreferences } from "@fructa/db";
import { readBoardBootstrap } from "@fructa/shared";
import { expect, it } from "vitest";
import { actorMiddleware } from "../middleware/auth.js";
import { errorHandler } from "../middleware/error-handler.js";
import { authRoutes } from "../routes/auth.js";
import { describeEmbeddedPostgres, useEmbeddedPostgres } from "./helpers/route-test-harness.js";

describeEmbeddedPostgres("authenticated board bootstrap", () => {
  const ctx = useEmbeddedPostgres("board-bootstrap-");

  it("uses the authenticated account and current memberships, including for instance admins", async () => {
    const userId = `bootstrap-${randomUUID()}`, companyId = randomUUID(), foreignId = randomUUID();
    const now = new Date();
    await ctx.db.insert(authUsers).values({ id: userId, name: "Bootstrap user", email: `${userId}@example.com`, emailVerified: true, createdAt: now, updatedAt: now });
    await ctx.db.insert(companies).values([
      { id: companyId, name: "Accessible", issuePrefix: `A${companyId.slice(0, 7)}` },
      { id: foreignId, name: "Directory only", issuePrefix: `B${foreignId.slice(0, 7)}` },
    ]);
    const [membership] = await ctx.db.insert(companyMemberships).values({
      companyId, principalType: "user", principalId: userId, membershipRole: "owner", status: "active",
    }).returning();
    await ctx.db.insert(instanceUserRoles).values({ userId, role: "instance_admin" });
    const app = express();
    app.use(actorMiddleware(ctx.db, { deploymentMode: "authenticated", resolveSession: async () => ({
      session: { id: "bootstrap-session", userId }, user: { id: userId, name: "Bootstrap user", email: `${userId}@example.com` },
    }) }));
    app.use("/api/auth", authRoutes(ctx.db));
    app.use(errorHandler);

    const first = await request(app).get(`/api/auth/get-session?userId=foreign-user&companyId=${foreignId}`).expect(200);
    expect(first.body.user.id).toBe(userId);
    expect(first.body.boardBootstrap.userId).toBe(userId);
    expect(first.body.boardBootstrap.companies.map((value: { id: string }) => value.id)).toEqual([companyId]);
    expect(first.body.boardBootstrap.boardAccess).toEqual({ userId, isInstanceAdmin: true, companyIds: [companyId] });
    expect(first.body.boardBootstrap.workspacePreference).toEqual({
      userId,
      coordinatorWorkspaceEnabled: true,
      timeZone: null,
      updatedAt: null,
    });
    expect(readBoardBootstrap(first.body.boardBootstrap, userId)?.companies[0]?.id).toBe(companyId);
    expect(readBoardBootstrap(first.body.boardBootstrap, userId)?.workspacePreference).toEqual({
      userId,
      coordinatorWorkspaceEnabled: true,
      timeZone: null,
      updatedAt: null,
    });
    expect(first.headers["cache-control"]).toBe("private, no-store");

    await ctx.db.update(companyMemberships).set({ status: "archived" }).where(eq(companyMemberships.id, membership!.id));
    await ctx.db.delete(instanceUserRoles).where(eq(instanceUserRoles.userId, userId));
    const revoked = await request(app).get("/api/auth/get-session").expect(200);
    expect(revoked.body.boardBootstrap.companies).toEqual([]);
    expect(revoked.body.boardBootstrap.boardAccess).toEqual({ userId, isInstanceAdmin: false, companyIds: [] });
  });

  it("avoids redundant board-access and permission-grant queries on GET /api/auth/get-session", async () => {
    const userId = `bootstrap-perf-${randomUUID()}`, companyId = randomUUID(), foreignId = randomUUID();
    const now = new Date();
    await ctx.db.insert(authUsers).values({ id: userId, name: "Bootstrap Perf", email: `${userId}@example.com`, emailVerified: true, createdAt: now, updatedAt: now });
    await ctx.db.insert(companies).values([
      { id: companyId, name: "Accessible", issuePrefix: `P${companyId.slice(0, 7)}` },
      { id: foreignId, name: "Foreign", issuePrefix: `F${foreignId.slice(0, 7)}` },
    ]);
    await ctx.db.insert(companyMemberships).values({
      companyId, principalType: "user", principalId: userId, membershipRole: "owner", status: "active",
    });
    const app = express();
    app.use(actorMiddleware(ctx.db, { deploymentMode: "authenticated", resolveSession: async () => ({
      session: { id: "bootstrap-perf-session", userId }, user: { id: userId, name: "Bootstrap Perf", email: `${userId}@example.com` },
    }) }));
    app.use("/api/auth", authRoutes(ctx.db));
    app.use(errorHandler);

    // Warm membership + instance-admin caches with one initial request.
    await request(app).get("/api/auth/get-session").expect(200);

    const capturedQueries: string[] = [];
    const prevDebug = ctx.db.$client.options.debug;
    ctx.db.$client.options.debug = (_connection, query) => {
      if (/^select /i.test(query.trim()) && !/pg_catalog\.pg_type/i.test(query)) {
        capturedQueries.push(query.trim());
      }
    };
    try {
      const warm = await request(app).get("/api/auth/get-session").expect(200);
      expect(warm.body.boardBootstrap.companies.map((c: { id: string }) => c.id)).toEqual([companyId]);
      expect(warm.body.boardBootstrap.boardAccess).toEqual({
        userId,
        isInstanceAdmin: false,
        companyIds: [companyId],
      });
    } finally {
      ctx.db.$client.options.debug = prevDebug;
    }

    // Must not re-read principal_permission_grants or duplicate auth_users lookup.
    expect(capturedQueries.some((q) => /principal_permission_grants/i.test(q))).toBe(false);
    expect(capturedQueries.filter((q) => /from "user"/i.test(q))).toHaveLength(1);
    // Companies query must filter by accessible company ids in SQL.
    const companyQuery = capturedQueries.find((q) => /from "companies"/i.test(q));
    expect(companyQuery).toBeDefined();
    expect(companyQuery).toMatch(/where\s+"companies"\."id"\s+in/i);
  });

  it("projects every company and the workspace preference for the local-trusted implicit board", async () => {
    const userId = "local-board";
    const firstId = randomUUID(), secondId = randomUUID();
    const now = new Date();
    await ctx.db.insert(authUsers).values({
      id: userId, name: "Local Board", email: "local@example.com", emailVerified: true, createdAt: now, updatedAt: now,
    });
    await ctx.db.insert(companies).values([
      { id: firstId, name: "First", issuePrefix: `L${firstId.slice(0, 7)}` },
      { id: secondId, name: "Second", issuePrefix: `M${secondId.slice(0, 7)}` },
    ]);
    await ctx.db.insert(userWorkspacePreferences).values({
      userId, coordinatorWorkspaceEnabled: false, classicWorkspaceEnabled: true, timeZone: "Europe/Paris",
    });
    const app = express();
    app.use((req, _res, next) => {
      req.actor = {
        type: "board",
        userId,
        userName: "Local user",
        userEmail: null,
        isInstanceAdmin: true,
        source: "local_implicit",
      };
      next();
    });
    app.use("/api/auth", authRoutes(ctx.db));
    app.use(errorHandler);

    const response = await request(app).get("/api/auth/get-session").expect(200);
    const seededIds = (await ctx.db.select({ id: companies.id }).from(companies))
      .map((company) => company.id)
      .sort();
    expect(response.body.boardBootstrap.userId).toBe(userId);
    expect(response.body.boardBootstrap.companies.map((company: { id: string }) => company.id).sort())
      .toEqual(seededIds);
    expect(response.body.boardBootstrap.boardAccess).toMatchObject({
      userId, isInstanceAdmin: true,
    });
    expect([...response.body.boardBootstrap.boardAccess.companyIds].sort()).toEqual(seededIds);
    expect(seededIds).toEqual(expect.arrayContaining([firstId, secondId]));
    expect(response.body.boardBootstrap.workspacePreference).toMatchObject({
      userId, coordinatorWorkspaceEnabled: false, timeZone: "Europe/Paris",
    });
  });
});
