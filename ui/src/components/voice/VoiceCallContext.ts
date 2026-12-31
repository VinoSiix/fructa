import { createContext } from "react";
import type { NativeVoiceConversationProps } from "./voice-conversation-props";
export const VoiceCallContext = createContext<{
  active: boolean;
  open(props: NativeVoiceConversationProps): void;
} | null>(null);
