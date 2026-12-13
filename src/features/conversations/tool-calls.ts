/**
 * Tool calls on the replay: labels, status meaning and how a result is broken into fields.
 * Same meaning as web's huzzy-cx/src/components/tool-card.tsx.
 */
import type { Tone } from '@/theme';

import type { ToolCall } from './api';
import { plainWords } from './plain-words';

export const TOOL_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: 'Running', tone: 'degraded' },
  succeeded: { label: 'Done', tone: 'verified' },
  failed: { label: 'Failed', tone: 'critical' },
};

export function toolStatus(status: string | null | undefined) {
  return TOOL_STATUS[status || 'pending'] ?? TOOL_STATUS.pending;
}

/** Tools carry a code name ("end_interaction"); people read "End interaction". */
export const toolLabel = plainWords;

/** Only results with something in them can be opened. */
export function hasResult(result: unknown): boolean {
  if (result == null || result === '') return false;
  if (typeof result === 'object') return Object.keys(result).length > 0;
  return true;
}

/** Oldest first, so the list reads in the order the agent worked. */
export function toolsOldestFirst(tools: ToolCall[]): ToolCall[] {
  return [...tools].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''));
}

/** Seconds from the call's start to `at`; null when either end is unknown. */
export function secondsIntoCall(at: string | null | undefined, startedAt: string | null | undefined): number | null {
  if (!at || !startedAt) return null;
  const seconds = (Date.parse(at) - Date.parse(startedAt)) / 1000;
  return Number.isFinite(seconds) ? Math.max(0, seconds) : null;
}

/** How a value is drawn in the fields view. */
export type ValueKind = 'empty' | 'boolean' | 'number' | 'text' | 'group';

export function valueKind(value: unknown): ValueKind {
  if (value === null || value === undefined) return 'empty';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'object') return 'group';
  return 'text';
}

/** A group's children as [label, value]: object keys in plain words, list items as "#1", "#2". */
export function groupEntries(value: object): [string, unknown][] {
  if (Array.isArray(value)) return value.map((item, index) => [`#${index + 1}`, item]);
  return Object.entries(value).map(([key, item]) => [toolLabel(key), item]);
}

// Values up to this length sit beside their label; longer text wraps under it.
const SHORT_VALUE_LENGTH = 24;

/** Whether a plain value is short enough to share a line with its label. */
export function isShortValue(value: unknown): boolean {
  const kind = valueKind(value);
  if (kind === 'group') return false;
  return kind !== 'text' || String(value).length <= SHORT_VALUE_LENGTH;
}
