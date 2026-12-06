import { deltaTone } from '@/ui/Metric';

import type { Fleet, TopIssue } from '../api';
import { fleetTiles, issueHref, outcomeParts, pct } from '../model';

const fleet: Fleet = {
  conversations: 120,
  finished: 100,
  ai_resolved_rate: 62.5,
  escalated_rate: 20,
  abandoned_rate: 10,
  avg_handle_seconds: 95,
  delta: { ai_resolved_rate: 4.04, escalated_rate: 3, conversations: -12, avg_handle_seconds: -8 },
  series: { conversations: [10, null, 30], ai_resolved_rate: [50, null, 70], escalated_rate: [] },
};

describe('fleet tiles: delta direction per metric (TOK-52)', () => {
  const tiles = Object.fromEntries(fleetTiles(fleet).map((tile) => [tile.key, tile]));

  it('a rise in AI resolution is good', () => {
    expect(tiles.ai_resolved.change).toBe(4);
    expect(deltaTone(tiles.ai_resolved.change!, tiles.ai_resolved.betterWhen)).toBe('verified');
  });

  it('a rise in escalations is bad: lower is better', () => {
    expect(deltaTone(tiles.escalated.change!, tiles.escalated.betterWhen)).toBe('critical');
  });

  it('a shorter handle time is good', () => {
    expect(deltaTone(tiles.handle.change!, tiles.handle.betterWhen)).toBe('verified');
  });

  it('rates move in points, counts in plain numbers', () => {
    expect(tiles.ai_resolved.unit).toBe(' pts');
    expect(tiles.conversations.unit).toBe('');
    expect(tiles.ai_resolved.value).toBe('63%');
  });

  it('a missing rate is a dash, never zero', () => {
    expect(pct(null)).toBe('—');
    const empty = fleetTiles({ ...fleet, ai_resolved_rate: null, delta: {} });
    expect(empty[0].value).toBe('—');
    expect(empty[0].change).toBeUndefined();
  });
});

describe('issueHref', () => {
  const issue: TopIssue = {
    kind: 'credits_low',
    title: 'Credits are running low',
    detail: '',
    action_label: 'Top up on web',
    target: 'web',
    path: '/app/settings/billing',
  };

  it('opens console pages through /open-on-web', () => {
    expect(issueHref(issue, 'https://app.kora.test')).toBe(
      `/open-on-web?url=${encodeURIComponent('https://app.kora.test/app/settings/billing')}`,
    );
  });

  it('goes straight to app routes', () => {
    expect(issueHref({ ...issue, target: 'app', path: '/approvals' }, 'https://x')).toBe('/approvals');
  });
});

describe('outcomeParts', () => {
  it('splits finished conversations and keeps the rest as Other', () => {
    expect(outcomeParts(fleet).map((part) => [part.key, part.value])).toEqual([
      ['ai', 63],
      ['escalated', 20],
      ['abandoned', 10],
      ['other', 7],
    ]);
  });
});
