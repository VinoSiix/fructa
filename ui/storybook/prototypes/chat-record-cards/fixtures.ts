import type { IndexedRecordOption } from "@/components/records/record-utils";
import type {
  ChatRecordBulkGroup,
  ChatRecordCleanupItem,
  ChatRecordDatabaseRef,
  ChatRecordEdgeNotice,
  ChatRecordFieldDiff,
  ChatRecordSummary,
  ChatRecordTableColumn,
  ChatRecordTableRow,
} from "./types";

export const STATUS_OPTIONS = {
  active: { id: "st-active", key: "active", label: "Active", tone: "info", group: "active" },
  inReview: { id: "st-in-review", key: "in_review", label: "In review", tone: "accent", group: "active" },
  ready: { id: "st-ready", key: "ready", label: "Ready", tone: "success", group: "done" },
  done: { id: "st-done", key: "done", label: "Done", tone: "success", group: "done" },
  draft: { id: "st-draft", key: "draft", label: "Draft", tone: "neutral", group: "not_started" },
  planned: { id: "st-planned", key: "planned", label: "Planned", tone: "warning", group: "not_started" },
  blocked: { id: "st-blocked", key: "blocked", label: "Blocked", tone: "danger", group: "active" },
  archived: { id: "st-archived", key: "archived", label: "Archived", tone: "muted", group: "cancelled" },
} satisfies Record<string, IndexedRecordOption>;

export const CHANNEL_OPTIONS = {
  x: { id: "ch-x", key: "x", label: "X", tone: "neutral" },
  blog: { id: "ch-blog", key: "blog", label: "Blog", tone: "info" },
  docs: { id: "ch-docs", key: "docs", label: "Docs", tone: "success" },
  hn: { id: "ch-hn", key: "hn", label: "HN", tone: "warning" },
  video: { id: "ch-video", key: "video", label: "Video", tone: "accent" },
} satisfies Record<string, IndexedRecordOption>;

export const DATABASES: Record<string, ChatRecordDatabaseRef> = {
  campaigns: {
    path: "marketing/campaigns",
    name: "Campaigns",
    singularName: "Campaign",
    href: "/records/marketing/campaigns",
  },
  waves: {
    path: "marketing/waves",
    name: "Waves",
    singularName: "Wave",
    href: "/records/marketing/waves",
  },
  deliverables: {
    path: "marketing/deliverables",
    name: "Deliverables",
    singularName: "Deliverable",
    href: "/records/marketing/deliverables",
  },
  assets: {
    path: "marketing/assets",
    name: "Assets",
    singularName: "Asset",
    href: "/records/marketing/assets",
  },
};

export const SLACK_CAMPAIGN_RECORD: ChatRecordSummary = {
  id: "cbe28d5d-a122-41d3-b04d-1381c3cfee15",
  recordKey: "slack-in-fructa",
  title: "Slack in Fructa",
  href: "/records/item/cbe28d5d-a122-41d3-b04d-1381c3cfee15",
  database: DATABASES.campaigns,
  status: STATUS_OPTIONS.active,
  generation: 2,
  updatedAt: "2m ago",
  updatedBy: "Launch Planner",
  excerpt:
    "Core positioning: talk to any agent on any harness (Claude, Codex, Antigravity) right inside Slack with per-requester authority, private-channel fences, and interactive approval cards.",
  properties: [
    {
      key: "launch_date",
      label: "Launch date",
      kind: "date",
      value: "2026-12-22",
      mono: true,
    },
    {
      key: "owner",
      label: "Owner",
      kind: "agent",
      value: "Launch Planner",
    },
    {
      key: "waves",
      label: "Waves",
      kind: "relation",
      relations: [
        { id: "w1", title: "Wave 1: Launch Day", href: "/records/item/w1" },
        { id: "w2", title: "Wave 2: Workflows & Tutorials", href: "/records/item/w2" },
        { id: "w3", title: "Wave 3: Deep Dives & Proof", href: "/records/item/w3" },
      ],
    },
    {
      key: "coverage",
      label: "Linked records",
      kind: "number",
      value: "14 deliverables · 12 assets",
      mono: true,
    },
  ],
  linkedTasks: [
    {
      identifier: "PAP-10529",
      title: "Launch Slack in Fructa",
      href: "/issues/PAP-10529",
    },
  ],
};

export const DELIVERABLE_COLUMNS: ChatRecordTableColumn[] = [
  { key: "channel", label: "Channel", kind: "select" },
  { key: "wave", label: "Wave", kind: "relation" },
  { key: "target_date", label: "Target", kind: "date", align: "right", mono: true },
];

export const CREATED_DELIVERABLES_ROWS: ChatRecordTableRow[] = [
  {
    id: "del-1",
    recordKey: "slack-launch-thread",
    title: "X Launch Thread: Talk to Any Agent on Any Harness in Slack",
    href: "/records/item/del-1",
    mutation: "created",
    status: STATUS_OPTIONS.inReview,
    cells: {
      channel: { option: CHANNEL_OPTIONS.x },
      wave: { relation: { id: "w1", title: "Wave 1", href: "/records/item/w1" } },
      target_date: { text: "Dec 22", mono: true },
    },
  },
  {
    id: "del-2",
    recordKey: "slack-integration-docs",
    title: "Connect Any Fructa Agent to Slack (Setup & Reference Docs)",
    href: "/records/item/del-2",
    mutation: "created",
    status: STATUS_OPTIONS.ready,
    cells: {
      channel: { option: CHANNEL_OPTIONS.docs },
      wave: { relation: { id: "w1", title: "Wave 1", href: "/records/item/w1" } },
      target_date: { text: "Dec 22", mono: true },
    },
  },
  {
    id: "del-3",
    recordKey: "slack-launch-blog",
    title: "Talk to Any Agent in Slack — Multi-Harness Launch Post",
    href: "/records/item/del-3",
    mutation: "created",
    status: STATUS_OPTIONS.draft,
    cells: {
      channel: { option: CHANNEL_OPTIONS.blog },
      wave: { relation: { id: "w1", title: "Wave 1", href: "/records/item/w1" } },
      target_date: { text: "Dec 22", mono: true },
    },
  },
  {
    id: "del-4",
    recordKey: "slack-w2-daily-briefings",
    title: "Social Clip: Send Daily Agent Briefings to Your Slack DM",
    href: "/records/item/del-4",
    mutation: "created",
    status: STATUS_OPTIONS.planned,
    cells: {
      channel: { option: CHANNEL_OPTIONS.video },
      wave: { relation: { id: "w2", title: "Wave 2", href: "/records/item/w2" } },
      target_date: { text: "Dec 26", mono: true },
    },
  },
  {
    id: "del-5",
    recordKey: "slack-w3-engineering-deep-dive",
    title: "How We Secured Multi-Harness AI Teammates in Slack",
    href: "/records/item/del-5",
    mutation: "created",
    status: STATUS_OPTIONS.planned,
    cells: {
      channel: { option: CHANNEL_OPTIONS.blog },
      wave: { relation: { id: "w3", title: "Wave 3", href: "/records/item/w3" } },
      target_date: { text: "Jan 02", mono: true },
    },
  },
  {
    id: "del-6",
    recordKey: "slack-w3-hn-show-post",
    title: "HN Post: Per-Requester Authority & Private-Channel Fences",
    href: "/records/item/del-6",
    mutation: "created",
    status: STATUS_OPTIONS.planned,
    cells: {
      channel: { option: CHANNEL_OPTIONS.hn },
      wave: { relation: { id: "w3", title: "Wave 3", href: "/records/item/w3" } },
      target_date: { text: "Jan 04", mono: true },
    },
  },
];

export const SLACK_CAMPAIGN_DIFFS: ChatRecordFieldDiff[] = [
  {
    key: "status",
    label: "Status",
    kind: "status",
    before: { option: STATUS_OPTIONS.draft },
    after: { option: STATUS_OPTIONS.active },
  },
  {
    key: "launch_date",
    label: "Launch date",
    kind: "date",
    before: { text: "TBD", mono: true },
    after: { text: "2026-12-22", mono: true },
  },
  {
    key: "key_message",
    label: "Key message",
    kind: "text",
    before: { text: "Demo Slack bot preview" },
    after: { text: "Talk to any agent, any harness, through Slack with Fructa" },
  },
  {
    key: "waves",
    label: "Waves",
    kind: "relation",
    deltaLabel: "+3 linked (Wave 1, Wave 2, Wave 3)",
  },
  {
    key: "assets",
    label: "Assets",
    kind: "relation",
    deltaLabel: "+12 linked · 3 demo assets replaced",
  },
];

export const WAVE_COLUMNS: ChatRecordTableColumn[] = [
  { key: "window", label: "Window", kind: "date", mono: true },
  { key: "items", label: "Scope", kind: "number", align: "right", mono: true },
];

export const WAVE_ROWS: ChatRecordTableRow[] = [
  {
    id: "w1",
    recordKey: "slack-wave-1-launch-day",
    title: "Slack — Wave 1: Launch Day",
    href: "/records/item/w1",
    mutation: "created",
    status: STATUS_OPTIONS.active,
    cells: {
      window: { text: "Dec 22 (D+0)", mono: true },
      items: { text: "5 deliverables · 6 assets", mono: true },
    },
  },
  {
    id: "w2",
    recordKey: "slack-wave-2-workflows-tutorials",
    title: "Slack — Wave 2: Workflows & Tutorials",
    href: "/records/item/w2",
    mutation: "created",
    status: STATUS_OPTIONS.planned,
    cells: {
      window: { text: "Dec 26 (D+4)", mono: true },
      items: { text: "5 deliverables · 4 assets", mono: true },
    },
  },
  {
    id: "w3",
    recordKey: "slack-wave-3-deep-dives-proof",
    title: "Slack — Wave 3: Deep Dives & Proof",
    href: "/records/item/w3",
    mutation: "created",
    status: STATUS_OPTIONS.planned,
    cells: {
      window: { text: "Jan 02 (D+11)", mono: true },
      items: { text: "4 deliverables · 2 assets", mono: true },
    },
  },
];

export const BULK_MUTATION_GROUPS: ChatRecordBulkGroup[] = [
  {
    id: "campaigns",
    database: DATABASES.campaigns,
    createdCount: 0,
    updatedCount: 1,
    archivedCount: 0,
    columns: [
      { key: "launch_date", label: "Launch", kind: "date", mono: true },
      { key: "linked", label: "Linked", kind: "number", align: "right", mono: true },
    ],
    rows: [
      {
        id: SLACK_CAMPAIGN_RECORD.id,
        recordKey: SLACK_CAMPAIGN_RECORD.recordKey,
        title: SLACK_CAMPAIGN_RECORD.title,
        href: SLACK_CAMPAIGN_RECORD.href,
        mutation: "updated",
        status: STATUS_OPTIONS.active,
        cells: {
          launch_date: { text: "2026-12-22", mono: true },
          linked: { text: "3 waves · 14 del · 12 assets", mono: true },
        },
      },
    ],
    totalCount: 1,
  },
  {
    id: "waves",
    database: DATABASES.waves,
    createdCount: 3,
    updatedCount: 0,
    archivedCount: 0,
    columns: WAVE_COLUMNS,
    rows: WAVE_ROWS,
    totalCount: 3,
  },
  {
    id: "deliverables",
    database: DATABASES.deliverables,
    createdCount: 14,
    updatedCount: 0,
    archivedCount: 2,
    columns: DELIVERABLE_COLUMNS,
    rows: CREATED_DELIVERABLES_ROWS,
    totalCount: 14,
  },
  {
    id: "assets",
    database: DATABASES.assets,
    createdCount: 12,
    updatedCount: 0,
    archivedCount: 1,
    columns: [
      { key: "format", label: "Format", kind: "select", mono: true },
      { key: "wave", label: "Wave", kind: "relation" },
    ],
    rows: [
      {
        id: "ast-1",
        recordKey: "slack-announcement-card",
        title: "Slack Announcement Card (16:9 + 1:1)",
        href: "/records/item/ast-1",
        mutation: "created",
        status: STATUS_OPTIONS.ready,
        cells: {
          format: { text: "PNG · 16:9", mono: true },
          wave: { relation: { id: "w1", title: "Wave 1", href: "/records/item/w1" } },
        },
      },
      {
        id: "ast-2",
        recordKey: "slack-hero-demo-video-60-90s",
        title: "Slack Widescreen Demo Walkthrough (16:9)",
        href: "/records/item/ast-2",
        mutation: "created",
        status: STATUS_OPTIONS.inReview,
        cells: {
          format: { text: "MP4 · 1:18", mono: true },
          wave: { relation: { id: "w1", title: "Wave 1", href: "/records/item/w1" } },
        },
      },
      {
        id: "ast-3",
        recordKey: "slack-square-launch-loop",
        title: "Slack Multi-Harness Square Launch Loop (1:1)",
        href: "/records/item/ast-3",
        mutation: "created",
        status: STATUS_OPTIONS.draft,
        cells: {
          format: { text: "MP4 · 0:24", mono: true },
          wave: { relation: { id: "w1", title: "Wave 1", href: "/records/item/w1" } },
        },
      },
    ],
    totalCount: 12,
  },
];

export const DEMO_CLEANUP_ITEMS: ChatRecordCleanupItem[] = [
  {
    id: "demo-1",
    title: "Slack Bot Demo Post (placeholder)",
    databasePath: "marketing/deliverables",
    reason: "Demo placeholder replaced by production Wave 1 launch thread",
    replacedBy: { id: "del-1", title: "X Launch Thread", href: "/records/item/del-1" },
    archivedAt: "2m ago",
  },
  {
    id: "demo-2",
    title: "Old Slack Screenshot Mockup",
    databasePath: "marketing/assets",
    reason: "Outdated UI; replaced by verified 5-screen capture set",
    replacedBy: { id: "ast-4", title: "Setup & Thread Screenshots", href: "/records/item/ast-4" },
    archivedAt: "2m ago",
  },
  {
    id: "demo-3",
    title: "Slack Launch Notes (scratch)",
    databasePath: "marketing/deliverables",
    reason: "Merged into Slack in Fructa campaign page body",
    replacedBy: { id: SLACK_CAMPAIGN_RECORD.id, title: "Slack in Fructa", href: SLACK_CAMPAIGN_RECORD.href },
    archivedAt: "2m ago",
  },
];

export const EDGE_NOTICES: ChatRecordEdgeNotice[] = [
  {
    kind: "redacted",
    databasePath: "finance/launch-budgets",
    message: "Private record in a restricted database",
    detail: "You don’t have read access to finance/launch-budgets. Ask an owner to share access if you need to inspect budget line items.",
  },
  {
    kind: "conflict",
    databasePath: "marketing/deliverables",
    recordTitle: "X Launch Thread: Talk to Any Agent on Any Harness in Slack",
    recordHref: "/records/item/del-1",
    message: "Update skipped due to concurrent edit",
    detail: "Another teammate saved revision v5 while this update was prepared against v4. Review the latest record before re-applying changes.",
    expectedGeneration: 4,
    currentGeneration: 5,
  },
];
