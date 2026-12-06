import type { BoardRow } from './api';

type Tone = 'verified' | 'degraded' | 'critical' | 'info' | 'neutral';

const STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  approved: { label: 'Approved', tone: 'info' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  running: { label: 'Running', tone: 'verified' },
  paused: { label: 'Paused', tone: 'degraded' },
  completed: { label: 'Finished', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const campaignStatus = (status: string) => STATUS[status] ?? { label: status, tone: 'neutral' as const };

/** Pause while it runs, resume while it's paused; nothing else changes from the phone. */
export function runAction(status: string): 'pause' | 'resume' | null {
  if (status === 'running') return 'pause';
  if (status === 'paused') return 'resume';
  return null;
}

/** The list's key metric: how many people it has reached out of its audience. */
export function reachLine(row: BoardRow): string {
  if (!row.audience_size) return 'No audience yet';
  const share = Math.round((row.reached * 100) / row.audience_size);
  return `${row.reached.toLocaleString()} of ${row.audience_size.toLocaleString()} reached (${share}%)`;
}
