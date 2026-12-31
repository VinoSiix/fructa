// @vitest-environment jsdom
import { clearLegacyChatMessageRequests } from "./chat-message-request";
import { describe, expect, it, vi } from "vitest";
import {
  parseRecentAgentChats,
  recordedAgentChatIssueId,
  recordAgentChatVisit,
} from "./recent-agent-chats";
import { commentsToTaskChatItems } from "@/components/task-chat/task-chat-adapter";
import type { IssueChatComment } from "./issue-chat-messages";

describe("agent chat navigation and session markers", () => {
  it("parses recent-agent-chat records, deduping and dropping invalid entries", () => {
    expect(parseRecentAgentChats('["a","a",null,1,"b"]')).toEqual(["a", "b"]);
    expect(parseRecentAgentChats("broken")).toEqual([]);
  });
  it("keeps visits personal and company scoped and moves only the visited agent", () => {
    localStorage.clear();
    recordAgentChatVisit("a", "user1", "agent1");
    recordAgentChatVisit("a", "user1", "agent2");
    recordAgentChatVisit("a", "user1", "agent1");
    recordAgentChatVisit("b", "user1", "agent3");
    recordAgentChatVisit("a", "user2", "agent4");
    expect(
      JSON.parse(localStorage.getItem("fructa.recentAgentChats:a:user1")!),
    ).toEqual(["agent1", "agent2"]);
    expect(
      JSON.parse(localStorage.getItem("fructa.recentAgentChats:b:user1")!),
    ).toEqual(["agent3"]);
    expect(
      JSON.parse(localStorage.getItem("fructa.recentAgentChats:a:user2")!),
    ).toEqual(["agent4"]);
  });
  it("remembers an existing conversation and clears its identity for a new empty chat", () => {
    recordAgentChatVisit("company-c", "user1", "agent1", "issue-1");
    expect(recordedAgentChatIssueId("company-c", "user1", "agent1")).toBe("issue-1");
    expect(recordedAgentChatIssueId("company-c", "user2", "agent1")).toBeNull();
    recordAgentChatVisit("company-c", "user1", "agent1", null);
    expect(recordedAgentChatIssueId("company-c", "user1", "agent1")).toBeNull();
  });
  it("recognizes a conversation cleared in another tab while retaining failed-write fallback", () => {
    const storageKey = "fructa.recentAgentChatIssue:company-d:user1:agent1";
    recordAgentChatVisit("company-d", "user1", "agent1", "issue-1");
    localStorage.removeItem(storageKey);
    expect(recordedAgentChatIssueId("company-d", "user1", "agent1")).toBeNull();

    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });
    try {
      recordAgentChatVisit("company-d", "user1", "agent1", "issue-2");
      expect(recordedAgentChatIssueId("company-d", "user1", "agent1")).toBe("issue-2");
    } finally {
      setItem.mockRestore();
    }
  });
  it("removes legacy plaintext retry records", () => {
    const scope = "company:user:agent";
    const key = `fructa:agent-chat-pending:${scope}`;
    localStorage.setItem(key, JSON.stringify([{ body: "private text", id: "old" }]));
    clearLegacyChatMessageRequests(scope);
    expect(localStorage.getItem(key)).toBeNull();
  });
  it("renders a processed /new as a divider without discarding earlier messages", () => {
    const comment = {
      id: "old",
      body: "Earlier message",
      authorType: "user",
      createdAt: new Date(),
    } as IssueChatComment;
    const items = commentsToTaskChatItems([
      comment,
      {
        ...comment,
        id: "reset",
        body: "/new",
        conversationSessionGeneration: 1,
      },
      { ...comment, id: "next", body: "Fresh message" },
    ]);
    expect(items.map((item) => item.kind)).toEqual([
      "message",
      "marker",
      "message",
    ]);
    expect(items[1]).toMatchObject({
      label: "New session",
      variant: "session_start",
    });
    expect(
      commentsToTaskChatItems([{ ...comment, body: "/new" }])[0].kind,
    ).toBe("message");
  });
});
