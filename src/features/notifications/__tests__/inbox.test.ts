import { groupByDay, inboxRoute, markRead, unreadCount, visibleItems } from '../api';

jest.mock('@/api', () => ({ api: {}, unwrap: jest.fn() }));

const page = {
  count: 2,
  page: 1,
  page_size: 50,
  items: [
    { id: 'a', title: 'A', body: '', created_at: '2026-12-04T09:00:00Z', read_at: null, payload: {} },
    { id: 'b', title: 'B', body: '', created_at: '2026-12-04T08:00:00Z', read_at: '2026-12-04T08:30:00Z', payload: {} },
  ],
};

it('counts unread', () => expect(unreadCount(page as never)).toBe(1));

it('marks one item read without touching already-read items', () => {
  const next = markRead(page as never, 'a', 'now');
  expect(next.items.map((i) => i.read_at)).toEqual(['now', '2026-12-04T08:30:00Z']);
  expect(markRead(page as never, 'b', 'now').items[1].read_at).toBe('2026-12-04T08:30:00Z');
});

it('filters unread', () => {
  expect(visibleItems(page as never, 'unread').map((i) => i.id)).toEqual(['a']);
  expect(visibleItems(page as never, 'all')).toHaveLength(2);
  expect(visibleItems(undefined, 'all')).toEqual([]);
});

it('routes rows like the push route', () => {
  expect(inboxRoute({ payload: { interaction_id: 'int-1' } })).toBe('/conversations/int-1');
  expect(inboxRoute({ payload: { event_type: 'interaction.overflow', aggregate_id: 'int-2' } })).toBe(
    '/conversations/int-2',
  );
  expect(inboxRoute({ payload: { event_type: 'high_risk_action.pending_approval', aggregate_id: 'hra-1' } })).toBe(
    '/approvals/hra-1',
  );
  expect(inboxRoute({ payload: { event_type: 'tool.enabled' } })).toBeNull();
  expect(inboxRoute({ payload: { interaction_id: '../../etc' } })).toBeNull();
});

it('groups by Today / Yesterday / date', () => {
  const at = (iso: string) => ({ ...page.items[0], id: iso, created_at: iso });
  const now = new Date(2026, 11, 4, 12);
  const items = [
    at(new Date(2026, 11, 4, 9).toISOString()),
    at(new Date(2026, 11, 4, 8).toISOString()),
    at(new Date(2026, 11, 3, 20).toISOString()),
    at(new Date(2026, 10, 30, 10).toISOString()),
  ];
  const groups = groupByDay(items as never, now, () => '30 Nov');
  expect(groups.map((g) => [g.title, g.items.length])).toEqual([
    ['Today', 2],
    ['Yesterday', 1],
    ['30 Nov', 1],
  ]);
});
