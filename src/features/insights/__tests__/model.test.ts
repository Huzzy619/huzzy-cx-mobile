import type { Digest, InsightItem } from '../api';
import { askAboutQuestion, planQuestion, stateLine, topCards } from '../model';

function item(rank: number, positive = false, actions: InsightItem['actions'] = []): InsightItem {
  return {
    id: `i${rank}`,
    rank,
    kind: positive ? 'best_day' : 'metric_shift',
    severity: positive ? 'info' : 'high',
    positive,
    headline: `Card ${rank}`,
    summary: 'Abandonment was 40.0% against a usual 5.0%.',
    drivers: [],
    actions,
    figures: {},
  };
}

function digest(patch: Partial<Digest>): Digest {
  return { state: 'ready', can_configure: false, items: [], ...patch } as Digest;
}

describe('daily insights model', () => {
  it('puts problems before good news and keeps three', () => {
    const cards = topCards([item(1, true), item(2), item(3), item(4), item(5)]);
    expect(cards.map((c) => c.id)).toEqual(['i2', 'i3', 'i4']);
  });

  it('asks about a card with its day and words', () => {
    expect(askAboutQuestion(item(1), '2026-12-13')).toBe(
      'Tell me more about this insight on 2026-12-13: Card 1. Abandonment was 40.0% against a usual 5.0%.',
    );
  });

  it('only offers a plan for an action marked as one, and never to run it', () => {
    expect(planQuestion(item(1))).toBeNull();
    const question = planQuestion(
      item(1, false, [{ text: 'Top up', question: 'Request a credit top-up', plan: true }]),
    );
    expect(question).toContain('Request a credit top-up');
    expect(question).toContain("don't run anything");
  });

  it('describes each state', () => {
    expect(stateLine(digest({ state: 'off' }))).toBeNull();
    expect(stateLine(digest({ state: 'off', can_configure: true }))).toContain('Turn them on');
    expect(stateLine(digest({ state: 'running', run_at_local: '06:30' }))).toContain('06:30');
    expect(stateLine(digest({ state: 'failed', last_ready_date: '2026-12-11' }))).toContain('2026-12-11');
    expect(stateLine(digest({ state: 'ready', items: [item(1)] }))).toBeNull();
    expect(stateLine(digest({ state: 'ready' }))).toContain('steady day');
  });
});
