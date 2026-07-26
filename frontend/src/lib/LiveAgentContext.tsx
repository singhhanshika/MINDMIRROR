import { createContext, useContext, ReactNode } from 'react';
import { useLiveAgent, LiveAgentState, ConnectionStatus } from './useLiveAgent';

interface LiveAgentContextValue extends LiveAgentState {
  connect: () => void;
  disconnect: () => void;
  toggleMic: () => void;
  sendText: (text: string) => void;
  sendMetadata: (payload: Record<string, unknown>) => boolean;
  clearMoodHistory: () => void;
}

const LiveAgentContext = createContext<LiveAgentContextValue | null>(null);

export function LiveAgentProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const value = useLiveAgent(userId);
  return <LiveAgentContext.Provider value={value}>{children}</LiveAgentContext.Provider>;
}

export function useLiveAgentContext() {
  const ctx = useContext(LiveAgentContext);
  if (!ctx) throw new Error('useLiveAgentContext must be used within a LiveAgentProvider');
  return ctx;
}

export type { ConnectionStatus };
