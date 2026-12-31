import agentmailDefinition from "./app-definitions/agentmail.json" with { type: "json" };
import type { AppDefinition } from "./types/app-definition.js";

/**
 * AgentMail's console key URL read straight from its app definition JSON.
 * Kept in its own tiny module so credential fields can show the link without
 * importing the generated ~1 MB app catalog.
 */
export const AGENTMAIL_API_KEYS_URL = (agentmailDefinition as unknown as AppDefinition).methods[0]!.consoleLinks!.keys!;
