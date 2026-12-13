/**
 * How a timeline step reads: its title, its time label and when the call started.
 * Same meaning as web's huzzy-cx/src/components/replay/replay-timeline.tsx.
 */
import type { Tone } from '@/theme';

import { offsetLabel, type TimelineItem } from './api';
import { checksOf, checksTimed, isHandoverCheck } from './handover';
import { plainWords } from './plain-words';

export const TOOL_BADGE: Record<string, { label: string; tone: Tone }> = {
  verified: { label: 'Done', tone: 'verified' },
  failed: { label: 'Failed', tone: 'critical' },
  pending: { label: 'Pending', tone: 'neutral' },
};

function payloadOf(item: TimelineItem): Record<string, unknown> {
  return (item.payload ?? {}) as Record<string, unknown>;
}

export function isHandoverStep(item: TimelineItem): boolean {
  return item.kind === 'ai' && isHandoverCheck(payloadOf(item));
}

/** Tool steps carry the tool's code name; every other step is already a sentence. */
export function stepTitle(item: TimelineItem): string {
  if (item.kind === 'tool') return plainWords(item.text);
  return item.text.charAt(0).toUpperCase() + item.text.slice(1);
}

/**
 * "02:15" into the call. Handover checks from older calls have no time of their own (the API
 * places them at the call's start), so they say so instead of a misleading 00:00.
 */
export function stepTime(item: TimelineItem): string {
  if (isHandoverStep(item) && !checksTimed(checksOf(payloadOf(item)))) return 'Time not recorded';
  return offsetLabel(item.at_ms);
}

/** When the call started (ms since epoch), worked back from a step's time and offset. */
export function callStartMs(item: TimelineItem): number | null {
  if (!item.at || item.at_ms == null) return null;
  const at = Date.parse(item.at);
  return Number.isFinite(at) ? at - item.at_ms : null;
}

export function toolBadge(item: TimelineItem) {
  return TOOL_BADGE[item.provenance] ?? TOOL_BADGE.pending;
}
