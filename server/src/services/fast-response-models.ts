import { models as anthropic } from "@fructa/adapter-claude-local";
import { models as openai } from "@fructa/adapter-codex-local";
import { models as google } from "@fructa/adapter-gemini-local";
import { models as xai } from "@fructa/adapter-grok-local";
import type { AiConnectionMetadata } from "@fructa/shared";

/** Catalogs follow the saved API connection, never the host CLI's credentials or environment. */
export function fastResponseCatalogModels(connection: Pick<AiConnectionMetadata, "provider" | "routing">) {
  if (connection.routing) return connection.routing.models ?? [];
  return { anthropic, openai, google, xai, openrouter: [], github: [] }[connection.provider];
}
