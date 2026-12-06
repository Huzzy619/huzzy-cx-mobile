import { formatDuration } from '@/core/format';

import type { Fleet, Period, TopIssue } from './api';
import { hrefFor } from './actions';

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

export const pct = (value: number | null | undefined) =>
  value === null || value === undefined ? '—' : `${Math.round(value)}%`;

export type Tile = {
  key: string;
  label: string;
  value: string;
  change?: number;
  unit: string;
  betterWhen: 'up' | 'down';
  trend: (number | null)[];
  ai?: boolean;
};

const rounded = (value: number | null | undefined) =>
  value === null || value === undefined ? undefined : Math.round(value * 10) / 10;

/**
 * The fleet tiles (MOB-SCR-30). Lower is better for escalations and handle time, so their deltas
 * colour the other way round (TOK-52). Rates move in points, not percent.
 */
export function fleetTiles(fleet: Fleet): Tile[] {
  const delta = fleet.delta ?? {};
  const series = fleet.series ?? {};
  return [
    {
      key: 'ai_resolved',
      label: 'AI resolved',
      value: pct(fleet.ai_resolved_rate),
      change: rounded(delta.ai_resolved_rate),
      unit: ' pts',
      betterWhen: 'up',
      trend: series.ai_resolved_rate ?? [],
      ai: true,
    },
    {
      key: 'escalated',
      label: 'Escalated',
      value: pct(fleet.escalated_rate),
      change: rounded(delta.escalated_rate),
      unit: ' pts',
      betterWhen: 'down',
      trend: series.escalated_rate ?? [],
    },
    {
      key: 'conversations',
      label: 'Conversations',
      value: fleet.conversations.toLocaleString(),
      change: rounded(delta.conversations),
      unit: '',
      betterWhen: 'up',
      trend: series.conversations ?? [],
    },
    {
      key: 'handle',
      label: 'Average handle',
      value: formatDuration(fleet.avg_handle_seconds),
      change: rounded(delta.avg_handle_seconds),
      unit: 's',
      betterWhen: 'down',
      trend: [],
    },
  ];
}

/** Where the top issue's button goes: an app route, or the console page via /open-on-web. */
export function issueHref(issue: TopIssue, webBaseUrl: string): string {
  return hrefFor({ kind: issue.target, path: issue.path }, webBaseUrl);
}

/** The parts of a finished conversation, for the Reports donut. */
export function outcomeParts(fleet: Fleet) {
  const finished = fleet.finished;
  const share = (rate: number | null | undefined) => Math.round(((rate ?? 0) * finished) / 100);
  const ai = share(fleet.ai_resolved_rate);
  const escalated = share(fleet.escalated_rate);
  const abandoned = share(fleet.abandoned_rate);
  return [
    { key: 'ai', label: 'Resolved by AI', value: ai, tone: 'ai' as const },
    { key: 'escalated', label: 'Needed a person', value: escalated, tone: 'brand' as const },
    { key: 'abandoned', label: 'Customer left', value: abandoned, tone: 'degraded' as const },
    {
      key: 'other',
      label: 'Other',
      value: Math.max(0, finished - ai - escalated - abandoned),
      tone: 'textSecondary' as const,
    },
  ].filter((part) => part.value > 0 || part.key !== 'other');
}

export const HEALTH_TONE = { ok: 'verified', attention: 'degraded', down: 'critical' } as const;
export const HEALTH_WORD = { ok: 'Working', attention: 'Needs a look', down: 'Down' } as const;
