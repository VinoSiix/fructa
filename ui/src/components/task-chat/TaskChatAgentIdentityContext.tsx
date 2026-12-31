import { createContext, useContext, type ReactNode } from "react";
import type { AvatarAgent } from "@/components/AgentAvatar";

export type TaskChatAgentIdentityLookup = (name: string) => AvatarAgent | null;

const noAgentIdentity: TaskChatAgentIdentityLookup = () => null;

const TaskChatAgentIdentityContext = createContext<TaskChatAgentIdentityLookup>(noAgentIdentity);

export function TaskChatAgentIdentityProvider({ lookup, children }: { lookup: TaskChatAgentIdentityLookup; children: ReactNode }) {
  return <TaskChatAgentIdentityContext.Provider value={lookup}>{children}</TaskChatAgentIdentityContext.Provider>;
}

export function useTaskChatAgentIdentity(): TaskChatAgentIdentityLookup {
  return useContext(TaskChatAgentIdentityContext);
}