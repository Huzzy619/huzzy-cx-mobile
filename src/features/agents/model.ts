import type { AgentPerformance, AgentRow, VoiceAgent } from './api';

const STATUS: Record<string, { label: string; tone: 'verified' | 'degraded' | 'neutral' }> = {
  published: { label: 'Live', tone: 'verified' },
  active: { label: 'Live', tone: 'verified' },
  draft: { label: 'Draft', tone: 'neutral' },
  paused: { label: 'Paused', tone: 'degraded' },
  archived: { label: 'Archived', tone: 'neutral' },
};

/** A voice agent is live when it has an active version, whatever its status word says. */
export function agentStatus(agent: VoiceAgent) {
  if (agent.active_version_id) return STATUS.published;
  return STATUS[agent.status] ?? { label: agent.status || 'Draft', tone: 'neutral' as const };
}

/** The list's key metric: last 7 days' conversations and AI resolution. */
export function weekLine(row: AgentRow | undefined): string {
  if (!row || row.conversations === 0) return 'No conversations in the last 7 days';
  const rate = row.ai_resolved_rate == null ? '' : ` · ${Math.round(row.ai_resolved_rate)}% resolved by AI`;
  return `${row.conversations.toLocaleString()} conversations${rate}`;
}

/** "v4" for the active version, if the performance data knows its number. */
export function liveVersion(agent: VoiceAgent, performance: AgentPerformance | undefined): string | null {
  if (!agent.active_version_id) return null;
  const match = performance?.versions?.find((row) => row.version_id === agent.active_version_id);
  return match ? `v${match.version}` : 'Live';
}
