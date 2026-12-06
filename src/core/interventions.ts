/**
 * Ported from huzzy-cx/src/lib/intervention.ts @ cb2772c (research/mobile/00-decisions.md §5).
 * Mobile owns this copy; diff against web during the quarterly SDK chore.
 *
 * Supervisor intervention modes (S26, M09). The API decides who hears whom in LiveKit; these
 * are only the words for it.
 */
export type InterventionMode = 'monitor' | 'whisper' | 'barge' | 'takeover';

export const INTERVENTION_MODES: InterventionMode[] = ['monitor', 'whisper', 'barge', 'takeover'];

export const MODE_LABEL: Record<InterventionMode, string> = {
  monitor: 'Monitor',
  whisper: 'Whisper',
  barge: 'Barge',
  takeover: 'Take over',
};

/** Tint per mode (INT-82: never coral or violet). Names of semantic tones in the theme. */
export const MODE_TONE = {
  monitor: 'info',
  whisper: 'degraded',
  barge: 'critical',
  takeover: 'critical',
} as const satisfies Record<InterventionMode, 'info' | 'degraded' | 'critical'>;

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || 'the agent';
}

/** Who hears the supervisor, in plain words (INT-80). */
export function supervisorAudienceCopy(mode: InterventionMode, agentName: string): string {
  const agent = agentName ? firstName(agentName) : 'the agent';
  switch (mode) {
    case 'monitor':
      return 'Nobody can hear you. You’re listening only.';
    case 'whisper':
      return `Only ${agent} can hear you`;
    case 'barge':
      return 'Everyone on the call can hear you';
    case 'takeover':
      return `You own this call. ${agent === 'the agent' ? 'The agent has' : `${agent} has`} left.`;
  }
}

/** What the agent sees when a supervisor intervenes on their call. */
export function agentAudienceCopy(mode: InterventionMode): string {
  switch (mode) {
    case 'monitor':
      return 'A supervisor is listening to this call.';
    case 'whisper':
      return 'Your supervisor is whispering. Only you can hear them.';
    case 'barge':
      return 'Your supervisor joined the call. Everyone can hear them.';
    case 'takeover':
      return 'Your supervisor took over this call.';
  }
}
