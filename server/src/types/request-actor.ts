import type { AgentApiKeyScope, ClientScopes } from "@fructa/shared";

/**
 * The actor Fructa's authentication middleware (server/src/middleware/auth.ts)
 * attaches to every request and authorization decisions are made against.
 *
 * This file is the single source of truth for the actor shape:
 * - the `Express.Request` augmentation below adds the `actor` property the
 *   middleware sets before handlers run (public routes that run without
 *   authentication guard with `"actor" in req`);
 * - `AuthorizationActor` in services/authorization.ts aliases this type, so
 *   the authorization service and request handlers cannot drift apart.
 *
 * Layer note: scripts/typecheck-layers.mjs places this file in the lowest
 * source layer that every other layer reads, so keep its imports
 * package-only — a relative import of a higher-layer file breaks that
 * layer's program with TS6307.
 *
 * Identity fields are populated only on paths with a board user behind the
 * request (session, board key, cloud tenant); agent and anonymous actors
 * omit them.
 */
export type RequestActor = {
  type: "board" | "agent" | "none";
  userId?: string | null;
  /** Display name of the signed-in board user. */
  userName?: string | null;
  /** Email of the signed-in board user. */
  userEmail?: string | null;
  sessionId?: string | null;
  companyIds?: string[];
  memberships?: Array<{ companyId: string; membershipRole?: string | null; status?: string }>;
  onBehalfOfMemberships?: Array<{ companyId: string; membershipRole?: string | null; status?: string }>;
  isInstanceAdmin?: boolean;
  ignoreInstanceAdmin?: boolean;
  /** Cloud stack role may manage experimental settings. */
  canManageExperimentalSettings?: boolean;
  agentId?: string | null;
  companyId?: string | null;
  keyId?: string | null;
  keyScope?: AgentApiKeyScope | null;
  /** Company pinned by the calling board API key. */
  keyCompanyId?: string | null;
  /** Profile pinned by the calling board API key. */
  keyLockedProfile?: string | null;
  /** Scopes pinned by the calling board API key. */
  keyScopes?: ClientScopes | null;
  runId?: string | null;
  onBehalfOfUserId?: string | null;
  /** A Fructa support session in a customer's workspace. */
  supportSession?: boolean;
  /** Pinned, server-derived external authorizer; never an agent-selected principal. */
  authorizingUserId?: string | null;
  /** Identity context pinned to the agent run, when one is active. */
  identityContextId?: string | null;
  source?:
    | "local_implicit"
    | "session"
    | "board_key"
    | "agent_key"
    | "agent_jwt"
    | "mcp_oauth"
    | "cloud_tenant"
    | "cloud_control"
    | "none";
};

declare global {
  namespace Express {
    interface Request {
      actor: RequestActor;
    }
  }
}