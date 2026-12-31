import { and, eq, isNull, sql } from "drizzle-orm";
import { authUsers, issues, issueThreadInteractions, type Db } from "@fructa/db";
import { ONBOARDING_CHAT_ORIGIN_KIND, ONBOARDING_WELCOME_CHOICE_KEY_PREFIX, type AskUserQuestionsResult } from "@fructa/shared";
import { searchPublicWork } from "./work-interview-search.js";

/** Only the individual interview run waits for search. Answer delivery stays independent. */
export async function readOnboardingWelcomeAnswer(db: Db, scope: {
  companyId: string; agentId: string; issueId: string; interactionId: string;
}): Promise<{ startingPoint?: string; startingPoints?: string[]; workLookup?: AskUserQuestionsResult["workLookup"] } | null> {
  const [welcome] = await db.select({
    result: issueThreadInteractions.result, answeredBy: issueThreadInteractions.resolvedByUserId,
    owner: issues.conversationUserId, createdBy: issues.createdByUserId, visibility: issues.visibility,
  }).from(issueThreadInteractions).innerJoin(issues, eq(issues.id, issueThreadInteractions.issueId)).where(and(
    eq(issues.id, scope.issueId), eq(issues.companyId, scope.companyId), eq(issues.conversationAgentId, scope.agentId),
    eq(issues.originKind, ONBOARDING_CHAT_ORIGIN_KIND), eq(issueThreadInteractions.companyId, scope.companyId),
    eq(issueThreadInteractions.id, scope.interactionId), eq(issueThreadInteractions.kind, "ask_user_questions"),
    eq(issueThreadInteractions.status, "answered"),
    eq(issueThreadInteractions.idempotencyKey, ONBOARDING_WELCOME_CHOICE_KEY_PREFIX + scope.issueId),
    isNull(issueThreadInteractions.createdByAgentId), isNull(issueThreadInteractions.createdByUserId),
    isNull(issueThreadInteractions.resolvedByAgentId), isNull(issueThreadInteractions.resolvedByRunId),
  ));
  if (!welcome?.result || !("answers" in welcome.result)) return null;
  const result = welcome.result;
  const optionIds = result.answers.find(answer => answer.questionId === "what_next")?.optionIds ?? [];
  const startingPoint = optionIds[0];
  const startingPoints = optionIds.length > 0 ? optionIds : undefined;
  if (!optionIds.includes("interview") || !welcome.owner || welcome.visibility !== "private"
    || welcome.owner !== welcome.createdBy || welcome.owner !== welcome.answeredBy) return { startingPoint, startingPoints };
  if (result.workLookup) return { startingPoint, startingPoints, workLookup: result.workLookup };

  const [identity] = await db.select({ name: authUsers.name, email: authUsers.email })
    .from(authUsers).where(eq(authUsers.id, welcome.owner));
  if (!identity?.email) return { startingPoint, startingPoints };
  const sources = await searchPublicWork(
    `Public professional profile, workplace and role for ${JSON.stringify(identity.name)} with work email ${JSON.stringify(identity.email)}`,
  );
  const workLookup = { sources, name: identity.name, domain: identity.email.split("@").at(-1) ?? "" };
  await db.update(issueThreadInteractions).set({ result: { ...result, workLookup } }).where(and(
    eq(issueThreadInteractions.id, scope.interactionId), eq(issueThreadInteractions.companyId, scope.companyId),
    eq(issueThreadInteractions.status, "answered"), sql`${issueThreadInteractions.result}->'workLookup' is null`,
  ));
  return { startingPoint, startingPoints, workLookup };
}
