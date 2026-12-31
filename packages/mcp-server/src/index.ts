import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { FructaApiClient } from "./client.js";
import { readConfigFromEnv, type FructaMcpConfig } from "./config.js";
import { createToolDefinitions } from "./tools.js";

export function createFructaMcpServer(config: FructaMcpConfig = readConfigFromEnv()) {
  const server = new McpServer({
    name: "fructa",
    version: "0.1.0",
  });

  const client = new FructaApiClient(config);
  const tools = createToolDefinitions(client, {
    enableInteractiveDecisionViews: config.enableInteractiveDecisionViews === true,
  });
  for (const tool of tools) {
    server.tool(tool.name, tool.description, tool.schema.shape, tool.execute);
  }

  return {
    server,
    tools,
    client,
  };
}

export async function runServer(config: FructaMcpConfig = readConfigFromEnv()) {
  const { server } = createFructaMcpServer(config);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
