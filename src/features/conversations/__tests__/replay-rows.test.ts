import { ApiError } from '@/api';

import type { Summary, TimelineItem, ToolCall } from '../api';
import { criterionScore } from '../components/QualityCard';
import { replayRows, replayTabs, rowKey, type ReplayData } from '../replay-rows';

const part = <T>(data?: T, error: unknown = null) => ({ data, error, refetch: jest.fn() });

const empty: ReplayData = {
  timeline: part(),
  transcripts: part(),
  summary: part(),
  turns: [],
  shownTurns: [],
  query: '',
  toolCalls: [],
  startedAt: null,
  evaluation: undefined,
  offline: false,
};

const keys = (...args: Parameters<typeof replayRows>) => replayRows(...args).map(rowKey);

it('offers Tools and Quality only when they have something', () => {
  expect(replayTabs(false, false).map((t) => t.value)).toEqual(['timeline', 'transcript', 'summary']);
  expect(replayTabs(true, true).map((t) => t.value)).toEqual(['timeline', 'transcript', 'tools', 'summary', 'quality']);
});

it('says why a tab has no data yet', () => {
  const forbidden = new ApiError(403, 'No');
  expect(keys('timeline', empty)).toEqual(['loading']);
  expect(keys('timeline', { ...empty, offline: true })).toEqual(['offline']);
  expect(keys('timeline', { ...empty, offline: true, timeline: part(undefined, forbidden) })).toEqual(['forbidden']);
  expect(keys('timeline', { ...empty, timeline: part(undefined, new Error('x')) })).toEqual(['error']);
});

it('retries the failed tab', () => {
  const timeline = part<{ items: TimelineItem[] }>(undefined, new Error('x'));
  const [row] = replayRows('timeline', { ...empty, timeline });
  if (row.kind === 'block' && row.key === 'error') row.retry();
  expect(timeline.refetch).toHaveBeenCalled();
});

it('lists timeline steps, marking the last', () => {
  const item = { kind: 'event' } as TimelineItem;
  const rows = replayRows('timeline', { ...empty, timeline: part({ items: [item, item] }) });
  expect(rows).toMatchObject([{ last: false }, { last: true }]);
  expect(rows.map(rowKey)).toEqual(['timeline0', 'timeline1']);
  expect(keys('timeline', { ...empty, timeline: part({ items: [] }) })).toEqual(['empty']);
});

it('tells an empty transcript from a search with no match', () => {
  const loaded = { ...empty, transcripts: part({}) };
  const turn = { speaker: 'ai' as const, text: 'Hi' };
  expect(keys('transcript', loaded)).toEqual(['empty']);
  expect(replayRows('transcript', { ...loaded, turns: [turn], query: ' zz ' })).toMatchObject([
    { key: 'no-match', query: 'zz' },
  ]);
  expect(keys('transcript', { ...loaded, turns: [turn], shownTurns: [{ turn, index: 0 }] })).toEqual(['turn0']);
});

it('times tool calls from the start of the call', () => {
  const tool = { id: 't1', created_at: '2026-12-01T10:00:05Z' } as ToolCall;
  const rows = replayRows('tools', { ...empty, toolCalls: [tool], startedAt: '2026-12-01T10:00:00Z' });
  expect(rows).toEqual([{ kind: 'tool', tool, atSeconds: 5 }]);
  expect(rows.map(rowKey)).toEqual(['t1']);
});

it('shows the summary with its models, or that there is none yet', () => {
  expect(keys('summary', { ...empty, summary: part<Summary | null>(null) })).toEqual(['empty']);
  expect(keys('summary', { ...empty, summary: part({} as Summary) })).toEqual(['summary', 'models']);
  expect(keys('quality', empty)).toEqual([]);
});

it('reads a criterion score in either shape', () => {
  expect(criterionScore(7.6)).toBe('8');
  expect(criterionScore({ score: 3 })).toBe('3');
  expect(criterionScore('good')).toBe('—');
});
