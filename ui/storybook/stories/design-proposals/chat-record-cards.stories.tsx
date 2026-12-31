import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import {
  BulkMutationSummaryCard,
  CleanupArchiveCard,
  CreatedRecordsTableCard,
  RecordEdgeNoticeCard,
  SingleRecordCard,
  UpdatedRecordDiffCard,
} from "../../prototypes/chat-record-cards/ChatRecordCards";
import {
  AgentMessage,
  ChatThreadFrame,
  ViewerMessage,
} from "../../prototypes/chat-record-cards/ChatThreadFrame";
import {
  BULK_MUTATION_GROUPS,
  CREATED_DELIVERABLES_ROWS,
  DATABASES,
  DELIVERABLE_COLUMNS,
  DEMO_CLEANUP_ITEMS,
  EDGE_NOTICES,
  SLACK_CAMPAIGN_DIFFS,
  SLACK_CAMPAIGN_RECORD,
} from "../../prototypes/chat-record-cards/fixtures";

function ChatRecordStoryHost({ narrow = false }: { narrow?: boolean }) {
  return (
    <ChatThreadFrame narrow={narrow}>
      <ViewerMessage>
        We need to launch Slack in Fructa — we already had some demo records for Slack
        that weren’t fleshed out deeply, so update or replace them with the real launch plan.
        The key idea is that you can talk to any agent, any harness, through Slack with Fructa.
      </ViewerMessage>

      <AgentMessage
        timestamp="1:24 PM"
        prose={
          <p>
            I replaced the three placeholder demo records, updated the main{" "}
            <strong>Slack in Fructa</strong> campaign, and created the full 3-wave launch plan
            across your marketing databases.
          </p>
        }
      >
        <UpdatedRecordDiffCard
          record={SLACK_CAMPAIGN_RECORD}
          diffs={SLACK_CAMPAIGN_DIFFS}
          notesSummary="Page body updated (+18 lines · positioning, audience, and wave milestones)"
        />
        <BulkMutationSummaryCard
          headline="Slack in Fructa launch plan"
          groups={BULK_MUTATION_GROUPS}
          defaultGroupId="deliverables"
        />
        <CleanupArchiveCard items={DEMO_CLEANUP_ITEMS} />
      </AgentMessage>
    </ChatThreadFrame>
  );
}

const meta = {
  id: "design-proposals-chat-record-cards",
  title: "Design proposals/Components/Rich record cards in chat",
  component: ChatRecordStoryHost,
  parameters: {
    layout: "fullscreen",
    initialEntries: ["/PAP/issues/PAP-10529"],
    docs: {
      description: {
        component:
          "Design exploration for presenting Fructa Record Database items as rich inline cards inside task and agent chats (modeled on PAP-10529: Launch Slack in Fructa). Covers single-record spotlight, created tables, property diffs, multi-database bulk rollups, demo cleanup/archive, and redacted/conflict states.",
      },
    },
    fructa: {
      capabilities: ["records/record-documents-and-tasks", "tasks/discussion"],
      home: "design-proposals",
      status: "proposed",
      implementation: "prototype",
      boundary: "fixtures",
      exception:
        "Design exploration for presenting Fructa Record Database items as rich inline cards inside task and agent chats.",
      notes:
        "Prototype rich record cards rendered inside chat threads using shared Fructa tokens, RecordOptionBadge, and RecordColumnIcon.",
    },
  },
  globals: { theme: "light" },
} satisfies Meta<typeof ChatRecordStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FullLaunchThread: Story = {
  name: "00 · Full PAP-10529 launch thread",
};

export const SingleRecordSpotlight: Story = {
  name: "01 · Single record spotlight",
  render: () => (
    <ChatThreadFrame>
      <ViewerMessage>Pull up the Slack in Fructa campaign record.</ViewerMessage>
      <AgentMessage
        timestamp="1:20 PM"
        prose={<p>Here’s the current campaign record and its linked launch waves.</p>}
      >
        <SingleRecordCard record={SLACK_CAMPAIGN_RECORD} />
      </AgentMessage>
    </ChatThreadFrame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = await canvas.findByTestId("chat-record-single");
    await expect(card).toHaveTextContent("Slack in Fructa");
    await expect(card).toHaveTextContent("marketing/campaigns");
    await expect(card).toHaveTextContent("PAP-10529");
  },
};

export const CreatedRecordsTable: Story = {
  name: "02 · Created batch (table of records)",
  render: () => (
    <ChatThreadFrame>
      <ViewerMessage>Create the deliverables for Waves 1–3.</ViewerMessage>
      <AgentMessage
        timestamp="1:22 PM"
        prose={
          <p>
            Created 6 deliverables across Waves 1–3 and linked each to the{" "}
            <strong>Slack in Fructa</strong> campaign.
          </p>
        }
      >
        <CreatedRecordsTableCard
          database={DATABASES.deliverables}
          columns={DELIVERABLE_COLUMNS}
          rows={CREATED_DELIVERABLES_ROWS}
          totalCreated={6}
          initialVisible={4}
        />
      </AgentMessage>
    </ChatThreadFrame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const showMore = await canvas.findByRole("button", { name: /Show 2 more/i });
    await userEvent.click(showMore);
    const table = canvas.getByRole("table");
    await expect(
      within(table).getByText(/HN Post: Per-Requester Authority/i),
    ).toBeInTheDocument();
  },
};

export const UpdatedRecordDiff: Story = {
  name: "03 · Updated record (property diff)",
  render: () => (
    <ChatThreadFrame>
      <ViewerMessage>
        Promote the demo Slack campaign record to production with the Dec 22 launch date.
      </ViewerMessage>
      <AgentMessage
        timestamp="1:23 PM"
        prose={<p>Updated the campaign record to v2 with the production messaging and linked waves.</p>}
      >
        <UpdatedRecordDiffCard
          record={SLACK_CAMPAIGN_RECORD}
          diffs={SLACK_CAMPAIGN_DIFFS}
          notesSummary="Page body updated (+18 lines · positioning, audience, and wave milestones)"
        />
      </AgentMessage>
    </ChatThreadFrame>
  ),
};

export const BulkMutationRollup: Story = {
  name: "04 · Multi-database bulk rollup",
  render: () => (
    <ChatThreadFrame>
      <ViewerMessage>
        Build out the entire Slack launch tree across Campaigns, Waves, Deliverables, and Assets.
      </ViewerMessage>
      <AgentMessage
        timestamp="1:24 PM"
        prose={
          <p>
            Completed the launch scaffold across 4 databases. Switch tabs below to inspect each
            database’s changes.
          </p>
        }
      >
        <BulkMutationSummaryCard
          headline="Slack in Fructa launch plan"
          groups={BULK_MUTATION_GROUPS}
          defaultGroupId="deliverables"
        />
      </AgentMessage>
    </ChatThreadFrame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const campaignsTab = await canvas.findByRole("tab", { name: /Campaigns/i });
    const wavesTab = canvas.getByRole("tab", { name: /Waves/i });
    const deliverablesTab = canvas.getByRole("tab", { name: /Deliverables/i });
    const assetsTab = canvas.getByRole("tab", { name: /Assets/i });

    await expect(deliverablesTab).toHaveAttribute("aria-selected", "true");
    deliverablesTab.focus();

    await userEvent.keyboard("{ArrowLeft}");
    await expect(wavesTab).toHaveAttribute("aria-selected", "true");
    await expect(
      within(within(canvas.getByRole("tabpanel")).getByRole("table")).getByText(
        "Slack — Wave 1: Launch Day",
      ),
    ).toBeInTheDocument();

    await userEvent.keyboard("{ArrowRight}");
    await expect(deliverablesTab).toHaveAttribute("aria-selected", "true");

    await userEvent.keyboard("{Home}");
    await expect(campaignsTab).toHaveAttribute("aria-selected", "true");
    await expect(
      within(within(canvas.getByRole("tabpanel")).getByRole("table")).getByText(
        "Slack in Fructa",
      ),
    ).toBeInTheDocument();

    await userEvent.keyboard("{End}");
    await expect(assetsTab).toHaveAttribute("aria-selected", "true");
    await expect(
      within(within(canvas.getByRole("tabpanel")).getByRole("table")).getByText(
        "Slack Announcement Card (16:9 + 1:1)",
      ),
    ).toBeInTheDocument();
  },
};

export const CleanupAndEdgeStates: Story = {
  name: "05 · Demo cleanup, redacted & conflict states",
  render: () => (
    <ChatThreadFrame>
      <AgentMessage
        timestamp="1:29 PM"
        prose={
          <p>
            Archived the 3 outdated demo records. Two other items needed attention: a restricted
            budget database and a concurrent edit on the launch thread.
          </p>
        }
      >
        <CleanupArchiveCard items={DEMO_CLEANUP_ITEMS} />
        {EDGE_NOTICES.map((notice) => (
          <RecordEdgeNoticeCard key={notice.kind} notice={notice} />
        ))}
      </AgentMessage>
    </ChatThreadFrame>
  ),
};

export const DarkModeThread: Story = {
  name: "06 · Dark mode",
  globals: { theme: "dark" },
};

export const MobileNarrowThread: Story = {
  name: "07 · Mobile narrow viewport",
  args: { narrow: true },
  globals: { viewport: { value: "mobile", isRotated: false } },
};
