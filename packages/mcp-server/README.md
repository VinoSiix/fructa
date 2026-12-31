# Fructa MCP Server

Model Context Protocol server for Fructa.

This package is a thin MCP wrapper over the existing Fructa REST API. It does
not talk to the database directly and it does not reimplement business logic.

## Authentication

The server reads its configuration from environment variables:

- `FRUCTA_API_URL` - Fructa base URL, for example `http://localhost:3100`
- `FRUCTA_API_KEY` - bearer token used for `/api` requests
- `FRUCTA_COMPANY_ID` - optional default company for company-scoped tools
- `FRUCTA_AGENT_ID` - optional default agent for checkout helpers
- `FRUCTA_RUN_ID` - optional run id forwarded on mutating requests

Inside an active heartbeat, Fructa also injects `FRUCTA_RUNTIME_TOOLS_*` variables. They enable the run-scoped `connections_search` and `connection_request` tools and expire with the run.

## Usage

```sh
npx -y @fructa/mcp-server
```

Or locally in this repo:

```sh
pnpm --filter @fructa/mcp-server build
node packages/mcp-server/dist/stdio.js
```

## Tool Surface

Run-scoped connection tools:

- `connections_search`
- `connection_request`

Read tools:

- `fructaMe`
- `fructaInboxLite`
- `fructaListAgents`
- `fructaGetAgent`
- `fructaListIssues`
- `fructaGetIssue`
- `fructaGetHeartbeatContext`
- `fructaListComments`
- `fructaGetComment`
- `fructaListIssueApprovals`
- `fructaListDocuments`
- `fructaGetDocument`
- `fructaListDocumentRevisions`
- `fructaListProjects`
- `fructaGetProject`
- `fructaGetIssueWorkspaceRuntime`
- `fructaWaitForIssueWorkspaceService`
- `fructaListGoals`
- `fructaGetGoal`
- `fructaListApprovals`
- `fructaGetApproval`
- `fructaGetApprovalIssues`
- `fructaListApprovalComments`

Write tools:

- `fructaCreateIssue`
- `fructaUpdateIssue`
- `fructaCheckoutIssue`
- `fructaReleaseIssue`
- `fructaAddComment`
- `fructaSuggestTasks`
- `fructaAskUserQuestions`
- `fructaRequestConfirmation`
- `fructaUpsertIssueDocument`
- `fructaRestoreIssueDocumentRevision`
- `fructaControlIssueWorkspaceServices`
- `fructaCreateApproval`
- `fructaLinkIssueApproval`
- `fructaUnlinkIssueApproval`
- `fructaApprovalDecision`
- `fructaAddApprovalComment`

Escape hatch:

- `fructaApiRequest`

`fructaApiRequest` is limited to paths under `/api` and JSON bodies. It is
meant for endpoints that do not yet have a dedicated MCP tool.
