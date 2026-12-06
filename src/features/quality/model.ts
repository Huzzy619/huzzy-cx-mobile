import { humanize } from '@/core/format';

import type { Review, ReviewNote } from './api';

/** "82" or "Not graded yet": a score is never invented before the grade is final. */
export const scoreText = (review: Review) =>
  review.total_score == null ? 'Not graded yet' : `${Math.round(review.total_score)}`;

/** Each rubric criterion as a labelled number, highest first. */
export function breakdown(review: Review): { key: string; label: string; value: number }[] {
  return Object.entries(review.score_breakdown ?? {})
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
    .map(([key, value]) => ({ key, label: humanize(key), value: Math.round(value) }))
    .sort((a, b) => b.value - a.value);
}

const ACK_WORD: Record<string, string> = { acknowledged: 'Acknowledged', disputed: 'Disputed' };

/** What the agent said about it, if anything. */
export const ackText = (review: Review) => ACK_WORD[review.agent_ack] ?? '';

export function notesOf(review: Review): ReviewNote[] {
  return (review.reviewer_notes ?? []).filter(
    (note): note is ReviewNote =>
      typeof note === 'object' && note !== null && typeof (note as ReviewNote).body === 'string',
  );
}

/** List line: who, then whether the agent has seen it. */
export function reviewLine(review: Review): string {
  const parts = [review.customer_name || 'Customer'];
  const ack = ackText(review);
  if (ack) parts.push(ack);
  else if (review.can_acknowledge) parts.push('Waiting for you');
  return parts.join(' · ');
}
