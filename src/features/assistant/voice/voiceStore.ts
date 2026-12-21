import type { TrackReferenceOrPlaceholder } from '@livekit/react-native';
import { create } from 'zustand';

import { deriveVoiceState, type VoiceState } from './voiceState';

type VoiceStore = {
  /** The user asked for voice mode and hasn't ended it. */
  requested: boolean;
  connected: boolean;
  muted: boolean;
  /** An Ask Kora run is answering. */
  running: boolean;
  agentSpeaking: boolean;
  /** Kora's voice, for the visualizer. */
  agentTrack: TrackReferenceOrPlaceholder | null;
  userCaption: string;
  koraCaption: string;
  error: string | null;
  /** Kora was asked to end the conversation: it says goodbye, then closes. */
  endAfterSpeech: boolean;
  start: () => void;
  end: () => void;
  set: (patch: Partial<Omit<VoiceStore, 'start' | 'end' | 'set'>>) => void;
};

const IDLE = {
  connected: false,
  muted: false,
  running: false,
  agentSpeaking: false,
  agentTrack: null,
  userCaption: '',
  koraCaption: '',
  endAfterSpeech: false,
};

/** Ask Kora voice mode as the screens see it (AK16). The controller owns the room and writes here. */
export const useVoiceStore = create<VoiceStore>((set) => ({
  requested: false,
  error: null,
  ...IDLE,
  start: () => set({ requested: true, error: null, ...IDLE }),
  end: () => set({ requested: false, ...IDLE }),
  set: (patch) => set(patch),
}));

export function useVoiceState(): VoiceState {
  const connected = useVoiceStore((s) => s.connected);
  const muted = useVoiceStore((s) => s.muted);
  const running = useVoiceStore((s) => s.running);
  const agentSpeaking = useVoiceStore((s) => s.agentSpeaking);
  return deriveVoiceState({ connected, muted, running, agentSpeaking });
}
