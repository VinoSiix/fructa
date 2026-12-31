import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import {
  AssistantRuntimeProvider,
  useAuiState,
  useExternalStoreRuntime,
  type AppendMessage,
  type AttachmentAdapter,
  type CompleteAttachment,
  type ExternalStoreAdapter,
  type ThreadMessage,
} from "@assistant-ui/react";
import type { Agent, Issue, IssueAttachment } from "@fructa/shared";
import { agentsApi } from "@/api/agents";
import { issuesApi } from "@/api/issues";
import { heartbeatsApi, type LiveRunForIssue } from "@/api/heartbeats";
import { AgentAvatar } from "@/components/AgentAvatar";
import { AppLogo } from "@/pages/apps/AppLogo";
import { Button } from "@/components/ui/button";
import { Link } from "@/lib/router";
import { AgentWakeDisabledNotice } from "@/components/AgentWakeDisabledNotice";
import { IssueAssigneePausedNotice } from "@/components/IssueAssigneePausedNotice";
import { agentNeedsModelToChat, CONNECT_MODEL_TO_CHAT, isAgentWakeOnDemandEnabled } from "@/lib/agent-chat-availability";
import { Thread } from "@/components/assistant-ui/elements/thread.aui";
import {
  useLiveRunTranscripts,
  type RunTranscriptSource,
} from "@/components/transcript/useLiveRunTranscripts";
import {
  buildIssueChatMessages,
  type IssueChatTranscriptEntry,
} from "@/lib/issue-chat-messages";
import { isIssueThreadInteraction } from "@/lib/issue-thread-interactions";
import { queryKeys } from "@/lib/queryKeys";
import { createUuid } from "@/lib/uuid";

// The interaction card is the heaviest chat-surface dependency (collapsible/
// markdown/proposal bodies) and only renders when a pending interaction exists
// or a system message carries one, so keep it out of the chats route's static
// chunk graph and fetch it only when an interaction actually renders (same
// policy as AttentionInteractionResolver).
const IssueThreadInteractionCard = lazy(() =>
  import("@/components/IssueThreadInteractionCard").then((module) => ({
    default: module.IssueThreadInteractionCard,
  })),
);

function InteractionCardLoading() {
  return (
    <div
      role="status"
      className="flex items-center gap-2 px-1 py-2 text-xs text-muted-foreground"
    >
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
      Loading interaction…
    </div>
  );
}

const COMMENT_PAGE_SIZE = 200;
const LIVE_POLL_MS = 1500;

function userMessageAttachment(attachment: IssueAttachment): CompleteAttachment {
  const name = attachment.originalFilename ?? "Attachment";
  const isImage = attachment.contentType.startsWith("image/");
  if (isImage) {
    return {
      id: attachment.id,
      type: "image",
      name,
      contentType: attachment.contentType,
      status: { type: "complete" } as const,
      content: [
        {
          type: "image" as const,
          image: attachment.contentPath,
          filename: name,
        },
      ],
    };
  }
  return {
    id: attachment.id,
    type: "file",
    name,
    contentType: attachment.contentType,
    status: { type: "complete" } as const,
    content: [
      {
        type: "file" as const,
        filename: name,
        data: attachment.contentPath,
        mimeType: attachment.contentType,
        sourceType: "url" as const,
      },
    ],
  };
}

interface AgentChatSurfaceProps {
  agent: Agent;
  issue: Issue | null;
  companyId: string;
  userId: string | null;
  ensureIssue: () => Promise<Issue>;
}

function readMessageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  const lines: string[] = [];
  for (const part of content) {
    if (
      typeof part === "object" &&
      part !== null &&
      "type" in part &&
      part.type === "text" &&
      "text" in part &&
      typeof part.text === "string"
    ) {
      lines.push(part.text);
    }
  }
  return lines.join("\n");
}

function readAppendText(message: AppendMessage): string {
  return message.content
    .filter(
      (part): part is Extract<(typeof message.content)[number], { type: "text" }> =>
        part.type === "text",
    )
    .map((part) => part.text)
    .join("\n")
    .trim();
}

interface ConnectorLink {
  name: string;
  service: string;
  href: string;
}

function extractConnectorLinks(text: string): ConnectorLink[] {
  const links: ConnectorLink[] = [];
  const seen = new Set<string>();
  const pattern = /\[([^\]]+)\]\(([^)\s]*\/apps\/[^)]*)\)/g;
  for (const match of text.matchAll(pattern)) {
    const label = match[1]?.trim() ?? "";
    const rawHref = match[2]?.trim() ?? "";
    if (!label || !rawHref) continue;
    const isConnectLabel = /^connect\s+/i.test(label);
    const isConnectHref = /\/apps\/connect(?:[?#]|$)/.test(rawHref);
    if (!isConnectLabel && !isConnectHref) continue;
    let service = "";
    try {
      service = new URL(rawHref, "http://localhost").searchParams.get("source") ?? "";
    } catch {
      service = "";
    }
    const name = label.replace(/^connect\s+/i, "").trim() || service || "app";
    const key = `${name}:${rawHref}`;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ name, service, href: rawHref });
  }
  return links;
}

function liveRunSource(run: LiveRunForIssue): RunTranscriptSource {
  return {
    id: run.id,
    createdAt: run.createdAt,
    status: run.status,
    adapterType: run.adapterType,
    runtimeMode: run.runtimeMode,
    logBytes: run.logBytes,
    lastOutputBytes: run.lastOutputBytes,
  };
}

/**
 * Agent chat page surface backed by assistant-ui's prebuilt Thread: message
 * list (markdown, reasoning, tool calls, attachments), composer with send and
 * stop, auto-scroll and accessibility. Fructa supplies the runtime adapter:
 * comments are messages, live run transcripts stream into the last assistant
 * turn, and pending interactions render directly above the composer.
 */
export function AgentChatSurface({
  agent,
  issue,
  companyId,
  userId,
  ensureIssue,
}: AgentChatSurfaceProps) {
  const queryClient = useQueryClient();
  const issueId = issue?.id ?? null;
  const resolvedCompanyId = issue?.companyId ?? companyId;

  const liveRunsQuery = useQuery({
    queryKey: queryKeys.issues.liveRuns(issueId ?? "new-chat"),
    queryFn: () => heartbeatsApi.liveRunsForIssue(issueId!),
    enabled: !!issueId,
    refetchInterval: LIVE_POLL_MS,
    refetchOnWindowFocus: true,
  });
  const liveRuns = useMemo<LiveRunForIssue[]>(
    () => liveRunsQuery.data ?? [],
    [liveRunsQuery.data],
  );
  const isRunning = liveRuns.length > 0;
  const agentPaused = agent.status === "paused";
  const needsModel = agentNeedsModelToChat(agent);
  const needsModelRef = useRef(needsModel);
  needsModelRef.current = needsModel;
  const wakeDisabled =
    !agentPaused && !isRunning && !isAgentWakeOnDemandEnabled(agent);
  const resumeAgent = useMutation({
    mutationFn: () => agentsApi.resume(agent.id, resolvedCompanyId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.agents.list(resolvedCompanyId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.agents.detail(agent.id),
        }),
      ]);
    },
  });
  // Set when a run ends and its reply comment has not landed yet; drives the
  // short post-run comment poll so the reply appears without a manual reload.
  const [awaitingRunId, setAwaitingRunId] = useState<string | null>(null);

  // Reads the same "recent" comments cache slot the issue chat bootstrap seeds,
  // so a warm load paints the conversation before the list request settles.
  const commentsQuery = useQuery({
    queryKey: issueId
      ? ([...queryKeys.issues.comments(issueId), "recent"] as const)
      : (["issues", "comments", "new-chat", "recent"] as const),
    queryFn: async () => {
      const rows = await issuesApi.listComments(issueId!, {
        order: "desc",
        limit: COMMENT_PAGE_SIZE,
      });
      const comments = [...rows].reverse();
      return {
        comments,
        hasMore: rows.length >= COMMENT_PAGE_SIZE,
        oldestCommentId: comments[0]?.id ?? null,
        latestCommentId: comments[comments.length - 1]?.id ?? null,
      };
    },
    enabled: !!issueId,
    refetchInterval: awaitingRunId
      ? 600
      : isRunning
        ? LIVE_POLL_MS
        : false,
  });

  const interactionsQuery = useQuery({
    queryKey: queryKeys.issues.interactions(issueId ?? "new-chat"),
    queryFn: () => issuesApi.listInteractions(issueId!),
    enabled: !!issueId,
    refetchInterval: isRunning ? LIVE_POLL_MS : false,
  });

  const attachmentsQuery = useQuery({
    queryKey: queryKeys.issues.attachments(issueId ?? "new-chat"),
    queryFn: () => issuesApi.listAttachments(issueId!),
    enabled: !!issueId,
    refetchInterval: isRunning ? LIVE_POLL_MS : false,
  });

  const transcriptRuns = useMemo(
    () => liveRuns.map(liveRunSource),
    [liveRuns],
  );
  const { transcriptByRun } = useLiveRunTranscripts({
    runs: transcriptRuns,
    companyId: resolvedCompanyId,
  });

  // The streaming assistant row disappears the moment the live run list
  // empties, while the final reply comment can land a moment later. Keep the
  // last streamed snapshot on screen until the post-run comment refetch
  // settles so the reply never blinks out between representations. The
  // snapshot is read during render (not through state) so the very first
  // frame without the live run already renders the held reply.
  const liveSnapshotRef = useRef<{
    run: LiveRunForIssue;
    entries: readonly IssueChatTranscriptEntry[];
  } | null>(null);
  const abandonedRunIdsRef = useRef<Set<string>>(new Set());
  const cancelRequestedRef = useRef(false);
  if (liveRuns.length > 0) {
    const run = liveRuns[liveRuns.length - 1];
    liveSnapshotRef.current = {
      run,
      entries: (transcriptByRun.get(run.id) ?? []) as unknown as readonly IssueChatTranscriptEntry[],
    };
  }
  // A run settling between polls is what posts the reply comment; refresh as
  // soon as the live run list empties instead of waiting for a manual reload,
  // and keep polling briefly until the reply comment is actually in the list.
  const wasRunningRef = useRef(false);
  useEffect(() => {
    if (isRunning) {
      wasRunningRef.current = true;
      cancelRequestedRef.current = false;
      return;
    }
    if (!wasRunningRef.current) return;
    wasRunningRef.current = false;
    if (!issueId) return;
    const snapshot = liveSnapshotRef.current;
    if (snapshot && !cancelRequestedRef.current) {
      setAwaitingRunId(snapshot.run.id);
    }
    void Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.issues.comments(issueId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.issues.interactions(issueId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.issues.attachments(issueId),
      }),
    ]);
  }, [isRunning, issueId, queryClient]);

  // Stop holding the streamed snapshot once the reply comment is in the list,
  // or give up after a grace window when the run ended without a reply.
  useEffect(() => {
    if (!awaitingRunId) return;
    const snapshot = liveSnapshotRef.current;
    if (!snapshot || snapshot.run.id !== awaitingRunId) {
      setAwaitingRunId(null);
      return;
    }
    const startedAt = new Date(
      snapshot.run.startedAt ?? snapshot.run.createdAt,
    ).getTime();
    const replied = (commentsQuery.data?.comments ?? []).some(
      (comment) =>
        comment.authorAgentId === agent.id &&
        new Date(comment.createdAt).getTime() >= startedAt,
    );
    if (replied) {
      liveSnapshotRef.current = null;
      setAwaitingRunId(null);
      return;
    }
    const timer = setTimeout(() => {
      abandonedRunIdsRef.current.add(awaitingRunId);
      liveSnapshotRef.current = null;
      setAwaitingRunId(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [awaitingRunId, commentsQuery.data, agent.id]);

  const agentMap = useMemo(
    () => new Map([[agent.id, agent]]),
    [agent],
  );

  const messages = useMemo<ThreadMessage[]>(() => {
    if (!issueId) return [];
    const comments = (commentsQuery.data?.comments ?? []).filter(
      (comment) => !comment.deletedAt,
    );
    const hasAgentReplySince = (run: LiveRunForIssue) => {
      const startedAt = new Date(run.startedAt ?? run.createdAt).getTime();
      return comments.some(
        (comment) =>
          comment.authorAgentId === agent.id &&
          new Date(comment.createdAt).getTime() >= startedAt,
      );
    };
    // After the live run list empties, hold the last streamed snapshot until
    // the reply comment is in the list. The snapshot is read during render so
    // the first frame without the live run already renders the held reply.
    const snapshot = liveRuns.length === 0 ? liveSnapshotRef.current : null;
    const stickyActive =
      snapshot !== null &&
      !hasAgentReplySince(snapshot.run) &&
      !abandonedRunIdsRef.current.has(snapshot.run.id) &&
      !cancelRequestedRef.current;
    const effectiveLiveRuns = liveRuns.length > 0
      ? liveRuns
      : stickyActive && snapshot
        ? [snapshot.run]
        : [];
    // A run posts its reply comment before the live run row disappears; blank
    // that run's streaming transcript once the final agent comment exists so
    // the reply never renders twice during the handoff.
    const transcriptsForMessages = new Map(
      transcriptByRun as unknown as ReadonlyMap<
        string,
        readonly IssueChatTranscriptEntry[]
      >,
    );
    if (stickyActive && snapshot) {
      transcriptsForMessages.set(snapshot.run.id, snapshot.entries);
    }
    for (const run of effectiveLiveRuns) {
      if (hasAgentReplySince(run)) {
        transcriptsForMessages.set(run.id, []);
      }
    }
    // Pending interactions render above the composer; resolved ones keep their
    // card ("Answers recorded") in the thread at the position they were asked.
    const resolvedInteractions = (interactionsQuery.data ?? []).filter(
      (interaction) => interaction.status !== "pending",
    );
    const built = buildIssueChatMessages({
      comments,
      interactions: resolvedInteractions,
      timelineEvents: [],
      linkedRuns: [],
      liveRuns: effectiveLiveRuns,
      transcriptsByRunId: transcriptsForMessages,
      issueId,
      companyId: resolvedCompanyId,
      agentMap,
      currentUserId: userId,
      issueStatus: issue?.status ?? null,
    });
    // Comment image/file attachments ride on the user message so the thread
    // renders them above the bubble, matching the uploaded comment linkage.
    const attachmentsByComment = new Map<string, CompleteAttachment[]>();
    for (const attachment of attachmentsQuery.data ?? []) {
      if (!attachment.issueCommentId) continue;
      const list = attachmentsByComment.get(attachment.issueCommentId) ?? [];
      list.push(userMessageAttachment(attachment));
      attachmentsByComment.set(attachment.issueCommentId, list);
    }
    // System-role messages (resolved interaction cards, system notices) render
    // through the custom SystemMessage slot.
    return built.map((message) => {
      if (message.role !== "user") return message;
      const attachments = attachmentsByComment.get(message.id);
      return attachments?.length ? { ...message, attachments } : message;
    });
  }, [
    issueId,
    commentsQuery.data,
    interactionsQuery.data,
    attachmentsQuery.data,
    liveRuns,
    awaitingRunId,
    transcriptByRun,
    resolvedCompanyId,
    agentMap,
    userId,
    issue?.status,
  ]);

  const pendingInteractions = useMemo(
    () =>
      (interactionsQuery.data ?? [])
        .filter((interaction) => interaction.status === "pending")
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        ),
    [interactionsQuery.data],
  );

  const invalidateIssueChat = useCallback(
    async (targetIssueId: string) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.issues.comments(targetIssueId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.issues.interactions(targetIssueId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.issues.attachments(targetIssueId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.issues.liveRuns(targetIssueId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.issues.activeRun(targetIssueId),
        }),
      ]);
    },
    [queryClient],
  );

  const uploadedAttachmentIdsRef = useRef(new Map<string, string>());
  const sendMessage = useCallback(
    async (body: string, attachmentIds?: string[]) => {
      if (needsModelRef.current) throw new Error(CONNECT_MODEL_TO_CHAT);
      const targetIssueId = issueId ?? (await ensureIssue()).id;
      const created = await issuesApi.addComment(
        targetIssueId,
        body,
        undefined,
        undefined,
        attachmentIds?.length ? attachmentIds : undefined,
        createUuid(),
      );
      queryClient.setQueryData<{
        comments: Awaited<ReturnType<typeof issuesApi.listComments>>;
        hasMore: boolean;
        oldestCommentId: string | null;
        latestCommentId: string | null;
      }>([...queryKeys.issues.comments(targetIssueId), "recent"], (current) => {
        const existing = current?.comments ?? [];
        const nextComments = existing.some((item) => item.id === created.id)
          ? existing.map((item) => (item.id === created.id ? created : item))
          : [...existing, created];
        return {
          comments: nextComments,
          hasMore: current?.hasMore ?? false,
          oldestCommentId: nextComments[0]?.id ?? null,
          latestCommentId: nextComments[nextComments.length - 1]?.id ?? null,
        };
      });
      await invalidateIssueChat(targetIssueId);
    },
    [issueId, ensureIssue, queryClient, invalidateIssueChat],
  );

  const liveRunsRef = useRef(liveRuns);
  liveRunsRef.current = liveRuns;
  const cancelRun = useCallback(async () => {
    if (!issueId) return;
    // User-stopped runs do not post a reply comment; don't hold partial output.
    cancelRequestedRef.current = true;
    await Promise.allSettled(
      liveRunsRef.current.map((run) => heartbeatsApi.cancel(run.id)),
    );
    await invalidateIssueChat(issueId);
  }, [issueId, invalidateIssueChat]);

  const sendRef = useRef(sendMessage);
  sendRef.current = sendMessage;
  const cancelRef = useRef(cancelRun);
  cancelRef.current = cancelRun;

  const attachmentAdapter = useMemo<AttachmentAdapter>(
    () => ({
      accept: "*/*",
      async add({ file }) {
        if (needsModelRef.current) throw new Error(CONNECT_MODEL_TO_CHAT);
        return {
          id: createUuid(),
          type: file.type.startsWith("image/") ? "image" : "file",
          name: file.name,
          contentType: file.type || "application/octet-stream",
          file,
          status: { type: "requires-action", reason: "composer-send" },
        };
      },
      async remove() {},
      async send(attachment): Promise<CompleteAttachment> {
        if (needsModelRef.current) throw new Error(CONNECT_MODEL_TO_CHAT);
        const targetIssueId = issueId ?? (await ensureIssue()).id;
        const uploaded = await issuesApi.uploadAttachment(
          resolvedCompanyId,
          targetIssueId,
          attachment.file,
        );
        uploadedAttachmentIdsRef.current.set(attachment.id, uploaded.id);
        const base = {
          id: attachment.id,
          type: attachment.type,
          name: attachment.name,
          contentType: attachment.contentType,
          status: { type: "complete" } as const,
        };
        if (attachment.type === "image") {
          return {
            ...base,
            content: [
              {
                type: "image",
                image: uploaded.contentPath,
                filename: attachment.name,
              },
            ],
          };
        }
        return {
          ...base,
          content: [
            {
              type: "file",
              filename: attachment.name,
              data: uploaded.contentPath,
              mimeType: attachment.contentType ?? "application/octet-stream",
              sourceType: "url",
            },
          ],
        };
      },
    }),
    [issueId, ensureIssue, resolvedCompanyId],
  );

  const isLoading =
    !!issueId && commentsQuery.isPending && commentsQuery.data === undefined;

  const adapter = useMemo<ExternalStoreAdapter<ThreadMessage>>(
    () => ({
      messages,
      isRunning,
      isLoading,
      onNew: async (message) => {
        const body = readAppendText(message);
        const attachmentIds = (message.attachments ?? [])
          .map((attachment) =>
            uploadedAttachmentIdsRef.current.get(attachment.id),
          )
          .filter((id): id is string => typeof id === "string");
        if (!body && attachmentIds.length === 0) return;
        for (const attachment of message.attachments ?? []) {
          uploadedAttachmentIdsRef.current.delete(attachment.id);
        }
        await sendRef.current(body, attachmentIds);
      },
      adapters: { attachments: attachmentAdapter },
      onCancel: async () => {
        await cancelRef.current();
      },
    }),
    [messages, isRunning, isLoading, attachmentAdapter],
  );
  const runtime = useExternalStoreRuntime(adapter);

  type CardProps = ComponentProps<typeof IssueThreadInteractionCard>;

  const handleAccept = useCallback<NonNullable<CardProps["onAcceptInteraction"]>>(
    async (interaction, selectedClientKeys, selectedOptionIds, rememberAction) => {
      if (!issueId) return;
      await issuesApi.acceptInteraction(issueId, interaction.id, {
        selectedClientKeys,
        selectedOptionIds,
        rememberAction,
      });
      await invalidateIssueChat(issueId);
    },
    [issueId, invalidateIssueChat],
  );
  const handleReject = useCallback<NonNullable<CardProps["onRejectInteraction"]>>(
    async (interaction, reason) => {
      if (!issueId) return;
      await issuesApi.rejectInteraction(issueId, interaction.id, reason);
      await invalidateIssueChat(issueId);
    },
    [issueId, invalidateIssueChat],
  );
  const handleAnswers = useCallback<
    NonNullable<CardProps["onSubmitInteractionAnswers"]>
  >(
    async (interaction, answers) => {
      if (!issueId) return;
      await issuesApi.respondToInteraction(issueId, interaction.id, { answers });
      await invalidateIssueChat(issueId);
    },
    [issueId, invalidateIssueChat],
  );
  const handleCancel = useCallback<NonNullable<CardProps["onCancelInteraction"]>>(
    async (interaction) => {
      if (!issueId) return;
      await issuesApi.cancelInteraction(issueId, interaction.id);
      await invalidateIssueChat(issueId);
    },
    [issueId, invalidateIssueChat],
  );
  const handleVerdicts = useCallback<
    NonNullable<CardProps["onSubmitInteractionVerdicts"]>
  >(
    async (interaction, verdicts) => {
      if (!issueId) return;
      await issuesApi.submitInteractionVerdicts(issueId, interaction.id, verdicts);
      await invalidateIssueChat(issueId);
    },
    [issueId, invalidateIssueChat],
  );
  const handleDecision = useCallback<
    NonNullable<CardProps["onSubmitInteractionDecision"]>
  >(
    async (interaction, decision) => {
      if (!issueId) return;
      await issuesApi.submitInteractionDecision(issueId, interaction.id, decision);
      await invalidateIssueChat(issueId);
    },
    [issueId, invalidateIssueChat],
  );
  const handleUploadImage = useCallback(
    async (file: File) => {
      if (!issueId) throw new Error("Chat is not ready yet.");
      const attachment = await issuesApi.uploadAttachment(
        resolvedCompanyId,
        issueId,
        file,
      );
      return attachment.contentPath;
    },
    [resolvedCompanyId, issueId],
  );

  const threadComponents = useMemo(
    () => ({
      Welcome: () => (
        <div className="mb-6 flex items-center gap-2 px-2 text-2xl font-medium tracking-tight">
          <AgentAvatar agent={agent} size={32} />
          <span>Chat with {agent.name}</span>
        </div>
      ),
      Indicator: () => (
        <span className="inline-flex align-middle" aria-label={`${agent.name} is working`}>
          <AgentAvatar agent={agent} size={24} />
        </span>
      ),
      ConnectorCard: () => {
        const text = useAuiState((s) => readMessageText(s.message.content));
        const links = extractConnectorLinks(text);
        if (links.length === 0) return null;
        return (
          <div className="mt-3 flex flex-col gap-2">
            {links.map((link) => (
              <div
                key={`${link.name}:${link.href}`}
                data-slot="chat-connector-card"
                className="border-border bg-muted/40 flex items-center gap-3 rounded-xl border p-3"
              >
                <AppLogo
                  name={link.name}
                  brandKey={link.service || undefined}
                  size={28}
                  compact
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-foreground">
                    Connect {link.name}
                  </div>
                  <div className="text-muted-foreground text-xs">
                    Let {agent.name} use your {link.name} account and tools.
                  </div>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link to={link.href}>Connect</Link>
                </Button>
              </div>
            ))}
          </div>
        );
      },
      BeforeComposer:
        agentPaused || needsModel || wakeDisabled || pendingInteractions.length > 0
          ? () => (
              <div className="flex flex-col gap-2">
                {agentPaused || needsModel ? (
                  <IssueAssigneePausedNotice
                    agent={agent}
                    issueStatus={issue?.status}
                    onResume={() => resumeAgent.mutateAsync().then(() => undefined)}
                    resuming={resumeAgent.isPending}
                  />
                ) : null}
                {wakeDisabled ? <AgentWakeDisabledNotice agent={agent} /> : null}
                {pendingInteractions.length > 0 ? (
                  <div className="flex max-h-[62vh] flex-col gap-2 overflow-y-auto pb-2">
                    <Suspense fallback={<InteractionCardLoading />}>
                      {pendingInteractions.map((interaction) => (
                        <IssueThreadInteractionCard
                          key={interaction.id}
                          interaction={interaction}
                          agentMap={agentMap}
                          currentUserId={userId}
                          onAcceptInteraction={handleAccept}
                          onRejectInteraction={handleReject}
                          onSubmitInteractionAnswers={handleAnswers}
                          onCancelInteraction={handleCancel}
                          onSubmitInteractionVerdicts={handleVerdicts}
                          onSubmitInteractionDecision={handleDecision}
                          onUploadImage={handleUploadImage}
                          primaryActionOnRight
                        />
                      ))}
                    </Suspense>
                  </div>
                ) : null}
              </div>
            )
          : undefined,
      SystemMessage: () => {
        const custom = useAuiState((s) => s.message.metadata.custom);
        const customRecord =
          typeof custom === "object" && custom !== null
            ? (custom as Record<string, unknown>)
            : undefined;
        const text = useAuiState((s) => readMessageText(s.message.content));
        const anchorId =
          typeof customRecord?.anchorId === "string"
            ? customRecord.anchorId
            : undefined;
        const interaction = isIssueThreadInteraction(customRecord?.interaction)
          ? customRecord.interaction
          : null;
        if (customRecord?.kind === "interaction" && interaction) {
          return (
            <div id={anchorId} className="py-1.5">
              <Suspense fallback={<InteractionCardLoading />}>
                <IssueThreadInteractionCard
                  interaction={interaction}
                  agentMap={agentMap}
                  currentUserId={userId}
                  onAcceptInteraction={handleAccept}
                  onRejectInteraction={handleReject}
                  onSubmitInteractionAnswers={handleAnswers}
                  onCancelInteraction={handleCancel}
                  onSubmitInteractionVerdicts={handleVerdicts}
                  onSubmitInteractionDecision={handleDecision}
                  onUploadImage={handleUploadImage}
                />
              </Suspense>
            </div>
          );
        }
        if (customRecord?.kind === "system_notice") {
          return (
            <div
              id={anchorId}
              className="text-muted-foreground px-2 py-1 text-xs leading-relaxed whitespace-pre-wrap"
            >
              {text}
            </div>
          );
        }
        return null;
      },
    }),
    [
      agent,
      agentPaused,
      needsModel,
      wakeDisabled,
      issue?.status,
      resumeAgent,
      pendingInteractions,
      agentMap,
      userId,
      handleAccept,
      handleReject,
      handleAnswers,
      handleCancel,
      handleVerdicts,
      handleDecision,
      handleUploadImage,
    ],
  );

  return (
    <div data-task-chat-shell="" className="flex h-full min-h-0 w-full flex-1 flex-col">
      <AssistantRuntimeProvider runtime={runtime}>
        <Thread
          components={threadComponents}
          autoFocus={!needsModel}
          composerDisabledReason={needsModel ? CONNECT_MODEL_TO_CHAT : undefined}
        />
      </AssistantRuntimeProvider>
    </div>
  );
}
