/**
 * What the visualizer shows (ASK-VOICE-35). The worker has no language model,
 * so LiveKit can't report "thinking": the app knows, because it owns the run.
 */
export type VoiceState = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'muted';

export function deriveVoiceState(input: {
  connected: boolean;
  muted: boolean;
  /** An Ask Kora run is answering. */
  running: boolean;
  /** Kora's voice is playing. */
  agentSpeaking: boolean;
}): VoiceState {
  if (!input.connected) return 'connecting';
  if (input.agentSpeaking) return 'speaking';
  if (input.running) return 'thinking';
  return input.muted ? 'muted' : 'listening';
}

/** The word under the visualizer. */
export const STATE_LABEL: Record<VoiceState, string> = {
  connecting: 'Connecting…',
  listening: 'Listening',
  thinking: 'Thinking…',
  speaking: 'Speaking',
  muted: 'Muted',
};
