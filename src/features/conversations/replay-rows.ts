/**
 * What the replay list shows on each tab, as plain data so it is unit-tested. ReplayBlock and the
 * screen turn rows into components.
 */
import { isForbidden, type Evaluation, type Summary, type TimelineItem, type ToolCall, type Turn } from './api';
import { secondsIntoCall } from './tool-calls';

export type Tab = 'timeline' | 'transcript' | 'tools' | 'summary' | 'quality';

/** A card or a message that isn't one of many: loading, errors, empty states, summary, quality. */
export type BlockRow =
  | { kind: 'block'; key: 'forbidden' | 'offline' | 'loading' }
  | { kind: 'block'; key: 'error'; error: unknown; retry: () => void }
  | { kind: 'block'; key: 'empty'; title: string; body?: string }
  | { kind: 'block'; key: 'no-match'; query: string }
  | { kind: 'block'; key: 'summary'; summary: Summary }
  | { kind: 'block'; key: 'models'; usage: Summary['session_usage'] }
  | { kind: 'block'; key: 'quality'; evaluation: Evaluation };

export type Row =
  | { kind: 'timeline'; item: TimelineItem; last: boolean }
  | { kind: 'turn'; turn: Turn; index: number }
  | { kind: 'tool'; tool: ToolCall; atSeconds: number | null }
  | BlockRow;

/** The parts of a query result the list needs. */
type Loadable<T> = { data?: T; error: unknown; refetch: () => unknown };

export type ReplayData = {
  timeline: Loadable<{ items: TimelineItem[] }>;
  transcripts: Loadable<unknown>;
  summary: Loadable<Summary | null>;
  turns: Turn[];
  shownTurns: { turn: Turn; index: number }[];
  query: string;
  toolCalls: ToolCall[];
  startedAt: string | null | undefined;
  evaluation: Evaluation | undefined;
  offline: boolean;
};

export function rowKey(row: Row, index: number): string {
  if (row.kind === 'block') return row.key;
  if (row.kind === 'tool') return row.tool.id;
  return `${row.kind}${index}`;
}

/** Tools and Quality are offered only when there is something in them. */
export function replayTabs(hasTools: boolean, hasQuality: boolean): { value: Tab; label: string }[] {
  const tabs: { value: Tab; label: string; show: boolean }[] = [
    { value: 'timeline', label: 'Timeline', show: true },
    { value: 'transcript', label: 'Transcript', show: true },
    { value: 'tools', label: 'Tools', show: hasTools },
    { value: 'summary', label: 'Summary', show: true },
    { value: 'quality', label: 'Quality', show: hasQuality },
  ];
  return tabs.filter((tab) => tab.show).map(({ value, label }) => ({ value, label }));
}

/** What stands in for a tab whose data hasn't arrived; null once it has. */
function waitingRows(part: Loadable<unknown>, offline: boolean): Row[] | null {
  if (part.data !== undefined) return null;
  if (isForbidden(part.error)) return [{ kind: 'block', key: 'forbidden' }];
  if (offline) return [{ kind: 'block', key: 'offline' }];
  if (part.error) return [{ kind: 'block', key: 'error', error: part.error, retry: () => void part.refetch() }];
  return [{ kind: 'block', key: 'loading' }];
}

function timelineRows({ timeline, offline }: ReplayData): Row[] {
  const waiting = waitingRows(timeline, offline);
  if (waiting) return waiting;
  const items = timeline.data?.items ?? [];
  if (!items.length) return [{ kind: 'block', key: 'empty', title: 'Nothing on the timeline yet' }];
  return items.map((item, i) => ({ kind: 'timeline', item, last: i === items.length - 1 }));
}

function transcriptRows({ transcripts, turns, shownTurns, query, offline }: ReplayData): Row[] {
  const waiting = waitingRows(transcripts, offline);
  if (waiting) return waiting;
  if (!turns.length) {
    const body = 'Transcripts are produced after a call ends.';
    return [{ kind: 'block', key: 'empty', title: 'No transcript yet', body }];
  }
  if (!shownTurns.length) return [{ kind: 'block', key: 'no-match', query: query.trim() }];
  return shownTurns.map(({ turn, index }) => ({ kind: 'turn', turn, index }));
}

function toolRows({ toolCalls, startedAt }: ReplayData): Row[] {
  return toolCalls.map((tool) => ({ kind: 'tool', tool, atSeconds: secondsIntoCall(tool.created_at, startedAt) }));
}

function summaryRows({ summary, offline }: ReplayData): Row[] {
  const waiting = waitingRows(summary, offline);
  if (waiting) return waiting;
  if (!summary.data) {
    const body = 'The AI summary appears shortly after the conversation ends.';
    return [{ kind: 'block', key: 'empty', title: 'No summary yet', body }];
  }
  return [
    { kind: 'block', key: 'summary', summary: summary.data },
    { kind: 'block', key: 'models', usage: summary.data.session_usage },
  ];
}

function qualityRows({ evaluation }: ReplayData): Row[] {
  return evaluation ? [{ kind: 'block', key: 'quality', evaluation }] : [];
}

const ROWS_FOR_TAB: Record<Tab, (data: ReplayData) => Row[]> = {
  timeline: timelineRows,
  transcript: transcriptRows,
  tools: toolRows,
  summary: summaryRows,
  quality: qualityRows,
};

export function replayRows(tab: Tab, data: ReplayData): Row[] {
  return ROWS_FOR_TAB[tab](data);
}
