// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TaskVoiceLauncher } from "./TaskVoiceLauncher";
import { chatEndpointsApi, type ChatEndpoint } from "@/api/chatEndpoints";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

// Count module loads: a static import resolves the conversation module at
// test-graph load time; the lazy boundary must keep it unresolved until the
// user opens a call.
const voiceConversation = vi.hoisted(() => ({ loads: 0 }));
vi.mock("./NativeVoiceConversation", () => {
  voiceConversation.loads += 1;
  return {
    NativeVoiceConversation: () => <div data-testid="mock-voice-conversation" />,
  };
});

vi.mock("@/api/chatEndpoints", () => ({
  chatEndpointsApi: { list: vi.fn() },
}));

const SPEKO_ENDPOINT: ChatEndpoint = {
  id: "ep-speko-1",
  companyId: "company-1",
  provider: "speko",
  status: "active",
  assignedAgentId: "agent-1",
  assignedAgentName: "Chief",
  allowUnlinkedPeople: false,
};

describe("TaskVoiceLauncher", () => {
  let container: HTMLDivElement;
  let root: Root;
  let client: QueryClient;

  beforeEach(() => {
    voiceConversation.loads = 0;
    vi.mocked(chatEndpointsApi.list).mockResolvedValue([SPEKO_ENDPOINT]);
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    client.clear();
    vi.restoreAllMocks();
  });

  const renderLauncher = () => (
    <QueryClientProvider client={client}>
      <TaskVoiceLauncher
        companyId="company-1"
        issueId="11111111-1111-4111-8111-111111111111"
        agentId="agent-1"
      />
    </QueryClientProvider>
  );

  it("renders the launcher without resolving the voice conversation module", async () => {
    await act(async () => {
      root.render(renderLauncher());
    });
    await vi.waitFor(() => {
      expect(container.textContent).toContain("Talk to Chief");
    });
    // The conversation UI (and the media stack it pulls in) must stay out of
    // the launcher's mount-time module graph on every task route.
    expect(voiceConversation.loads).toBe(0);
    expect(container.querySelector('[data-testid="mock-voice-conversation"]')).toBeNull();
  });

  it("lazy-loads the voice conversation when the call opens", async () => {
    await act(async () => {
      root.render(renderLauncher());
    });
    await vi.waitFor(() => {
      expect(container.textContent).toContain("Talk to Chief");
    });
    const talkButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Talk to"),
    )!;
    await act(async () => {
      talkButton.click();
    });
    await vi.waitFor(() => {
      expect(container.querySelector('[data-testid="mock-voice-conversation"]')).toBeTruthy();
    });
    expect(voiceConversation.loads).toBe(1);
  });
});