import agentmailDefinition from "./app-definitions/agentmail.json" with { type: "json" };
import discordDefinition from "./app-definitions/discord.json" with { type: "json" };
import githubCodeReviewBotDefinition from "./app-definitions/github-code-review-bot.json" with { type: "json" };
import imessagePhotonDefinition from "./app-definitions/imessage-photon.json" with { type: "json" };
import microsoftTeamsDefinition from "./app-definitions/microsoft-teams.json" with { type: "json" };
import slackbotDefinition from "./app-definitions/slackbot.json" with { type: "json" };
import spekoDefinition from "./app-definitions/speko.json" with { type: "json" };
import telegramDefinition from "./app-definitions/telegram.json" with { type: "json" };
import type { AppDefinition } from "./types/app-definition.js";

/**
 * Store app definitions that declare a chat-channel connection method
 * (`purpose: "channel"`). Kept as direct per-file JSON imports so chat
 * connector screens can resolve provider metadata without pulling the ~1 MB
 * generated app catalog. Pinned to `APP_STORE_DEFINITIONS` and catalog order
 * by `chat-channel-apps.test.ts`.
 */
export const CHAT_CHANNEL_APP_DEFINITIONS: readonly AppDefinition[] = [
  agentmailDefinition,
  githubCodeReviewBotDefinition,
  slackbotDefinition,
  microsoftTeamsDefinition,
  imessagePhotonDefinition,
  telegramDefinition,
  discordDefinition,
  spekoDefinition,
] as unknown as AppDefinition[];
