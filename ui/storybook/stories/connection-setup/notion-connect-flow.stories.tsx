import { useMemo } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  CONNECTABLE_APP_DEFINITIONS,
  type AppDefinition,
  type ToolConnection,
} from "@fructa/shared";
import { queryKeys } from "@/lib/queryKeys";
import { Browse } from "@/pages/apps/Browse";
import {
  OAuthConnectStateScreen,
  type OAuthConnectPhase,
} from "@/pages/apps/AppsConnect";
import { ReconnectCard } from "@/pages/apps/app-detail/AdvancedPanel";

const COMPANY_ID = "company-storybook";
const NOTION = CONNECTABLE_APP_DEFINITIONS.find(
  (app) => app.slug === "notion",
) as AppDefinition;
const ZAPIER = CONNECTABLE_APP_DEFINITIONS.find(
  (app) => app.slug === "zapier",
) as AppDefinition;
const GITHUB = CONNECTABLE_APP_DEFINITIONS.find(
  (app) => app.slug === "github",
) as AppDefinition;

function seededClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: Infinity,
        gcTime: Infinity,
        retry: false,
        refetchOnMount: false,
      },
    },
  });
  client.setQueryData(queryKeys.apps.gallery(COMPANY_ID), {
    apps: [NOTION, ZAPIER, GITHUB],
    credentialSources: {
      vercelConnect: {
        available: true,
        enabled: true,
        authentication: "access_token",
        manageUrl: "https://vercel.com/connect",
        reason: null,
      },
    },
  });
  client.setQueryData(queryKeys.tools.applications(COMPANY_ID), {
    applications: [
      {
        id: "application-notion",
        companyId: COMPANY_ID,
        name: "Notion",
        applicationKey: "notion",
        status: "active",
        metadata: {},
      },
    ],
  });
  client.setQueryData(queryKeys.tools.connections(COMPANY_ID), {
    connections: [notionConnection()],
  });
  client.setQueryData(queryKeys.access.companyUserDirectory(COMPANY_ID), {
    users: [
      {
        principalId: "board-user",
        status: "active",
        user: {
          id: "board-user",
          name: "Dotta",
          email: "dotta@example.com",
          image: null,
        },
      },
    ],
  });
  return client;
}

function BrowseHost() {
  const client = useMemo(() => seededClient(), []);
  return (
    <QueryClientProvider client={client}>
      <div className="mx-auto max-w-5xl p-6">
        <Browse />
      </div>
    </QueryClientProvider>
  );
}

function OAuthStateHost({
  phase,
  error,
}: {
  phase: OAuthConnectPhase;
  error?: string;
}) {
  return (
    <div className="mx-auto max-w-5xl p-6">
      <OAuthConnectStateScreen
        entry={NOTION}
        phase={phase}
        error={error}
        onRetry={() => undefined}
        onBack={() => undefined}
        onCancel={() => undefined}
      />
    </div>
  );
}

function notionConnection(
  overrides: Partial<ToolConnection> = {},
): ToolConnection {
  return {
    id: "connection-notion",
    companyId: COMPANY_ID,
    applicationId: "application-notion",
    name: "Notion",
    uid: "notion-storybook",
    connectionKind: "managed",
    connectionPurpose: "tool",
    ownership: "dcr",
    transport: "mcp_remote",
    authKind: "oauth",
    credentialSource: "fructa_vault",
    credentialPolicy: "per_user",
    status: "active",
    transportConfig: { url: "https://mcp.notion.com/mcp" },
    config: {
      url: "https://mcp.notion.com/mcp",
      sourceTemplateKey: "notion",
      oauth: { provider: "notion", connectedAt: "2026-08-06T19:00:00.000Z" },
    },
    credentialSecretRefs: [],
    credentialRefs: [],
    healthStatus: "healthy",
    healthMessage: null,
    healthCheckedAt: new Date("2026-08-06T19:00:00.000Z"),
    lastError: null,
    enabled: true,
    createdByAgentId: null,
    createdByUserId: "board-user",
    createdAt: new Date("2026-08-06T18:55:00.000Z"),
    updatedAt: new Date("2026-08-06T19:00:00.000Z"),
    ...overrides,
  };
}

function ReconnectRequiredHost() {
  return (
    <div className="mx-auto max-w-3xl p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Notion</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Connection needs attention
        </p>
      </header>
      <ReconnectCard
        connection={notionConnection({
          healthStatus: "failed",
          healthMessage:
            "Notion authorization expired or was revoked (invalid_grant).",
          lastError: "invalid_grant",
        })}
        galleryEntry={NOTION}
        onReconnected={() => undefined}
      />
    </div>
  );
}

function VercelConnectProvenanceHost() {
  return (
    <div className="mx-auto max-w-3xl p-6">
      <ReconnectCard
        connection={notionConnection({
          credentialSource: "vercel_connect",
          externalCredential: {
            provider: "vercel_connect",
            connectorId: "scl_storybook",
            connectorUid: "notion-fructa",
            service: "notion",
            connectorType: "oauth",
            principalMode: "user",
            headerName: "Authorization",
            headerPrefix: "Bearer ",
            scopes: ["*"],
          },
          healthStatus: "failed",
          healthMessage: "This Vercel Connect identity needs authorization.",
        })}
        galleryEntry={NOTION}
        onReconnected={() => undefined}
      />
    </div>
  );
}

const meta: Meta = {
  id: "apps-notion-mcp-connect-flow-pap-16650",
  title: "Apps, channels, and extensions/Connection setup/Apps/Notion MCP connect flow (PAP-16650)",
  parameters: { layout: "fullscreen",
    fructa: {
      "capabilities": [
        "connection-setup/credentials",
        "connection-setup/failure"
      ],
      "implementation": "production",
      "boundary": "fixtures"
    },
  },
};
export default meta;

type Story = StoryObj;

export const BrowseEntry: Story = {
  name: "1 — Browse entry",
  render: () => <BrowseHost />,
};

export const ConnectEntry: Story = {
  name: "2 — Connect entry",
  render: () => <OAuthStateHost phase="entry" />,
};

export const InFlight: Story = {
  name: "3 — In flight",
  render: () => <OAuthStateHost phase="starting" />,
};

export const ConnectError: Story = {
  name: "4 — Connect error",
  render: () => (
    <OAuthStateHost
      phase="error"
      error="Fructa couldn’t reach Notion’s authorization service. Check the connection and try again."
    />
  ),
};

export const ReconnectRequired: Story = {
  name: "5 — Reconnect required",
  render: () => <ReconnectRequiredHost />,
};

export const VercelConnectReconnect: Story = {
  name: "6 — Vercel Connect reconnect",
  render: () => <VercelConnectProvenanceHost />,
};
