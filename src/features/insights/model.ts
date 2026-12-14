import type { Digest, InsightItem } from './api';

/** The cards Home shows: problems first, at most three (ASK-MOB, AK10). */
export function topCards(items: InsightItem[], count = 3): InsightItem[] {
  return [...items].sort((a, b) => Number(a.positive) - Number(b.positive) || a.rank - b.rank).slice(0, count);
}

/** "Tell me more" for a card: the question Ask Kora opens with (ASK-INS-12). */
export function askAboutQuestion(item: InsightItem, date: string | null | undefined): string {
  const day = date ? ` on ${date}` : '';
  return `Tell me more about this insight${day}: ${item.headline}. ${item.summary}`.trim();
}

/** The suggested action that can become a plan, phrased so Kora drafts and doesn't run it. */
export function planQuestion(item: InsightItem): string | null {
  const action = item.actions.find((a) => a.plan);
  if (!action) return null;
  return `${String(action.question)}. Draft a plan for me to review; don't run anything yet.`;
}

/** One line for the digest's state when it has no cards to show. */
export function stateLine(digest: Digest): string | null {
  switch (digest.state) {
    case 'off':
      return digest.can_configure ? 'Daily insights are off. Turn them on in Settings on the web.' : null;
    case 'none':
    case 'pending':
    case 'running':
      return `Preparing today’s insights${digest.run_at_local ? ` (usually ready soon after ${digest.run_at_local})` : ''}.`;
    case 'failed':
      return digest.last_ready_date
        ? `Today’s insights couldn’t be prepared. The last ones are from ${digest.last_ready_date}.`
        : 'Today’s insights couldn’t be prepared.';
    case 'skipped':
      return 'No insights were prepared for this day.';
    default:
      return digest.items?.length ? null : 'Nothing stood out that you can see. A steady day.';
  }
}
