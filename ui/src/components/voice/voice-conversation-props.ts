import type { voiceSessionsApi } from "@/api/voiceSessions";
import type { connectSpekoVoiceMedia } from "@/lib/speko-voice-media";
import type { VoiceCallJournal } from "@/lib/voice-call-attempt";

export interface NativeVoiceConversationProps {
  companyId: string;
  endpointId: string;
  issueId?: string;
  managed?: boolean;
  autoStart?: boolean;
  newConversation?: boolean;
  onEndedChange?: (ended: boolean) => void;
  journal?: VoiceCallJournal;
  agentName: string;
  /** Story fixtures replace the external client and media, never the component. */
  client?: typeof voiceSessionsApi;
  connect?: typeof connectSpekoVoiceMedia;
}