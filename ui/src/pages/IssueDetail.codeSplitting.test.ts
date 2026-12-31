import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const UI_SRC_DIR = path.resolve(__dirname, "..");

function readSource(relativePath: string): string {
  return readFileSync(path.join(UI_SRC_DIR, relativePath), "utf8");
}

function hasStaticValueImport(source: string, specifierFragment: string): boolean {
  const staticImportRe = /^import\s+(?!type\b)[\s\S]*?\s+from\s+["']([^"']+)["'];?/gm;
  for (const match of source.matchAll(staticImportRe)) {
    const specifier = match[1];
    if (specifier?.includes(specifierFragment)) {
      return true;
    }
  }
  return false;
}

describe("IssueDetail bundle code-splitting boundaries", () => {
  it("keeps heavy non-first-frame panels, dialogs, and classic thread out of IssueDetail static imports", () => {
    const source = readSource("pages/IssueDetail.tsx");
    const lazyModules = [
      "../components/IssueChatThread",
      "../components/task-side-panel",
      "../components/IssueProperties",
      "../components/IssueRunLedger",
      "../components/IssueDocumentsSection",
      "../components/IssuePlanDecompositionsSection",
      "../components/FileViewerSheet",
      "task-side-panel/browse/TaskPanelIndex",
      "TaskDecisionRecord",
      "ExternallyConnectedTaskBanner",
      "IssueRecoveryActionCard",
      "ExecutionBlockerNotice",
      "ImageGalleryModal",
      "IssueRelatedWorkPanel",
      "ExecutionStageDecisionCard",
      "AgentWorkPanels",
    ];

    for (const specifier of lazyModules) {
      expect(
        hasStaticValueImport(source, specifier),
        `IssueDetail.tsx should not statically import ${specifier}`,
      ).toBe(false);
    }
  });

  it("keeps classic IssueChatThread and conditional protocol/embed cards lazy in TaskChatThread", () => {
    const threadSource = readSource("components/TaskChatThread.tsx");
    expect(hasStaticValueImport(threadSource, "IssueChatThread")).toBe(false);
    expect(hasStaticValueImport(threadSource, "TaskChatProtocolCard")).toBe(false);
    expect(hasStaticValueImport(threadSource, "PluginChatTurnEmbeds")).toBe(false);

    const viewSource = readSource("components/task-chat/TaskChatThreadView.tsx");
    expect(hasStaticValueImport(viewSource, "TaskChatRecordActivityCard")).toBe(false);
    expect(hasStaticValueImport(viewSource, "TaskChatProtocolCard")).toBe(false);
    expect(hasStaticValueImport(viewSource, "PluginChatTurnEmbeds")).toBe(false);

    const runnerTurnSource = readSource("components/task-chat/TaskChatRunnerTurn.tsx");
    expect(hasStaticValueImport(runnerTurnSource, "TaskChatProtocolCard")).toBe(false);
    expect(hasStaticValueImport(runnerTurnSource, "PluginChatTurnEmbeds")).toBe(false);

    const liveTailSource = readSource("components/task-chat/TaskChatLiveTail.tsx");
    expect(hasStaticValueImport(liveTailSource, "TaskChatProtocolCard")).toBe(false);
  });

  it("deep-imports the side-panel toggle instead of the dnd-carrying barrel", () => {
    const source = readSource("pages/IssueDetail.tsx");
    const staticImportRe = /^import\s+(?!type\b)[\s\S]*?\s+from\s+["']([^"']+)["'];?/gm;
    const specifiers = [...source.matchAll(staticImportRe)].map((match) => match[1] ?? "");
    // The barrel re-exports SidePanelTabs, whose @dnd-kit tab drag drags
    // sortable.esm (~54 KB) into this route's static closure and preload
    // list even though the task side panel itself is lazy.
    expect(specifiers.some((specifier) => /(^|\/)side-panel$/.test(specifier))).toBe(false);
    expect(specifiers).toContain("../components/side-panel/SidePanelFrame");
    // The deep-imported frame must stay dnd-free for the pin above to hold.
    expect(
      hasStaticValueImport(readSource("components/side-panel/SidePanelFrame.tsx"), "@dnd-kit"),
    ).toBe(false);
  });

  it("keeps AttentionInteractionResolver and IssueShareSheet lazy", () => {
    const pendingQuestionsSource = readSource("components/coordinator/CoordinatorChatPendingQuestions.tsx");
    expect(hasStaticValueImport(pendingQuestionsSource, "AttentionInteractionResolver")).toBe(false);

    const privacyActionsSource = readSource("components/IssuePrivacyActions.tsx");
    expect(hasStaticValueImport(privacyActionsSource, "IssueShareSheet")).toBe(false);
  });

  it("keeps the interaction card lazy in AgentChatSurface so the chats route skips its chain", () => {
    const source = readSource("components/AgentChatSurface.tsx");
    // The card only renders for pending interactions or interaction system
    // messages; statically importing it dragged its 16-chunk exclusive chain
    // (~116 KB transfer) into every /prefix/chats load, including the
    // head-script preload list.
    expect(hasStaticValueImport(source, "IssueThreadInteractionCard")).toBe(false);
    // It must stay a dynamic import so the chunk is fetched only when an
    // interaction actually renders.
    expect(source).toMatch(/import\("@\/components\/IssueThreadInteractionCard"\)/);
  });
});
