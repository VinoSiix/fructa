import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "@fructa/db";
import {
  chatConversations,
  chatEndpoints,
  chatPublications,
} from "@fructa/db";
import type {
  ChatProvider,
  ChatPublicationState,
  ExternalChannelBindingSummary,
} from "@fructa/shared";
import { chatProviderConversationUrl } from "./chat-provider-links.js";

const bindingSummaryColumns = {
  conversationId: chatConversations.id,
  externalLabel: chatConversations.externalLabel,
  providerUrl: chatConversations.providerUrl,
  isDirectMessage: chatConversations.isDirectMessage,
  externalThreadId: chatConversations.externalThreadId,
  endpointId: chatEndpoints.id,
  provider: chatEndpoints.provider,
  botDisplayName: chatEndpoints.botDisplayName,
  botUsername: chatEndpoints.botUsername,
  publicationState: chatPublications.state,
};

interface BindingSummaryRow {
  conversationId: string;
  externalLabel: string;
  providerUrl: string | null;
  isDirectMessage: boolean;
  externalThreadId: string;
  endpointId: string;
  provider: ChatProvider;
  botDisplayName: string | null;
  botUsername: string | null;
  publicationState: ChatPublicationState | null;
}

export interface ExternalChannelBindingWithEndpointAuth {
  binding: ExternalChannelBindingSummary;
  endpoint: {
    id: string;
    companyId: string;
    connectionId: string;
    assignedAgentId: string;
  };
}

function toExternalChannelBindingSummary(
  row: BindingSummaryRow,
): ExternalChannelBindingSummary {
  // Retained Telegram DM URLs may predate the private-chat link correction.
  // Task banners and issue-detail bindings must open the current configured
  // bot, not the human username, without rewriting historical source evidence.
  const externalUrl =
    row.provider === "telegram" && row.isDirectMessage
      ? chatProviderConversationUrl({
          provider: "telegram",
          botUsername: row.botUsername,
          threadId: row.externalThreadId,
          providerMessageId: "",
          raw: { chat: { type: "private" } },
        })
      : row.providerUrl;
  return {
    endpointId: row.endpointId,
    provider: row.provider,
    botLabel: row.botDisplayName,
    externalLabel: row.externalLabel,
    externalUrl,
    conversationId: row.conversationId,
    publicationState: row.publicationState ?? null,
    assignedAgentLocked: true,
  };
}

/**
 * Single-query lookup for the task-facing chat binding alongside the minimal
 * endpoint authorization coordinates (companyId, connectionId, assignedAgentId).
 * The company predicate is required so callers cannot use a globally unique
 * task id as a cross-company discovery oracle.
 */
export async function getExternalChannelBindingWithEndpointAuth(
  db: Db,
  companyId: string,
  issueId: string,
): Promise<ExternalChannelBindingWithEndpointAuth | null> {
  const row = await db
    .select({
      ...bindingSummaryColumns,
      endpointCompanyId: chatEndpoints.companyId,
      endpointConnectionId: chatEndpoints.connectionId,
      endpointAssignedAgentId: chatEndpoints.assignedAgentId,
    })
    .from(chatConversations)
    .innerJoin(
      chatEndpoints,
      and(
        eq(chatEndpoints.companyId, chatConversations.companyId),
        eq(chatEndpoints.id, chatConversations.endpointId),
      ),
    )
    .leftJoin(
      chatPublications,
      and(
        eq(chatPublications.companyId, chatConversations.companyId),
        eq(chatPublications.conversationId, chatConversations.id),
      ),
    )
    .where(
      and(
        eq(chatConversations.companyId, companyId),
        eq(chatConversations.issueId, issueId),
      ),
    )
    .orderBy(desc(chatPublications.createdAt), desc(chatConversations.createdAt))
    .limit(1)
    .then((rows) => rows[0] ?? null);

  if (!row) return null;
  return {
    binding: toExternalChannelBindingSummary(row),
    endpoint: {
      id: row.endpointId,
      companyId: row.endpointCompanyId,
      connectionId: row.endpointConnectionId,
      assignedAgentId: row.endpointAssignedAgentId,
    },
  };
}

/**
 * Derive the task-facing chat binding from durable Fructa records. The
 * company predicate is intentionally part of the lookup so callers cannot use
 * a globally unique task id as a cross-company discovery oracle.
 */
export async function getExternalChannelBindingSummary(
  db: Db,
  companyId: string,
  issueId: string,
): Promise<ExternalChannelBindingSummary | null> {
  const resolved = await getExternalChannelBindingWithEndpointAuth(
    db,
    companyId,
    issueId,
  );
  return resolved?.binding ?? null;
}

/**
 * Batched form of getExternalChannelBindingSummary for issue payloads that read
 * several tasks at once (chat bootstrap). One query for all readable tasks;
 * the newest publication/conversation per task wins, matching the single lookup.
 */
export async function getExternalChannelBindingSummariesForIssues(
  db: Db,
  companyId: string,
  issueIds: readonly string[],
): Promise<Map<string, ExternalChannelBindingSummary>> {
  const summaries = new Map<string, ExternalChannelBindingSummary>();
  if (issueIds.length === 0) return summaries;
  const rows = await db
    .select({
      issueId: chatConversations.issueId,
      ...bindingSummaryColumns,
    })
    .from(chatConversations)
    .innerJoin(
      chatEndpoints,
      and(
        eq(chatEndpoints.companyId, chatConversations.companyId),
        eq(chatEndpoints.id, chatConversations.endpointId),
      ),
    )
    .leftJoin(
      chatPublications,
      and(
        eq(chatPublications.companyId, chatConversations.companyId),
        eq(chatPublications.conversationId, chatConversations.id),
      ),
    )
    .where(
      and(
        eq(chatConversations.companyId, companyId),
        inArray(chatConversations.issueId, issueIds),
      ),
    )
    .orderBy(desc(chatPublications.createdAt), desc(chatConversations.createdAt));
  for (const row of rows) {
    if (!row.issueId || summaries.has(row.issueId)) continue;
    summaries.set(row.issueId, toExternalChannelBindingSummary(row));
  }
  return summaries;
}
