import { CHAT_CHANNEL_APP_DEFINITIONS } from "@fructa/shared/chat-channel-apps";
import type { AppDefinition } from "@fructa/shared";
import type { ChatProvider } from "@/api/chatEndpoints";

const definitionsByProvider = new Map<ChatProvider, AppDefinition>();
for (const definition of CHAT_CHANNEL_APP_DEFINITIONS) {
  for (const method of definition.methods) {
    if (method.purpose === "channel" && method.provider) {
      definitionsByProvider.set(method.provider, definition);
    }
  }
}

export const chatPluginDefinitions = [...definitionsByProvider.values()];

export function chatPluginDefinition(provider: ChatProvider): AppDefinition | undefined {
  return definitionsByProvider.get(provider);
}
