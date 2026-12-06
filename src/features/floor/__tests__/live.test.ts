import type { Floor } from '../api';
import { floorAlerts, freshnessLabel, mergeMetrics, mergePresence } from '../live';

jest.mock('@/lib/query/client', () => ({ queryClient: { setQueriesData: jest.fn() } }));

const queue = (id: string, wait: number | null, target = 60) => ({
  id,
  name: `Queue ${id}`,
  waiting: wait === null ? 0 : 1,
  oldest_wait_seconds: wait,
  target_wait_seconds: target,
  service_level: 90,
  abandoned_today: 0,
});

const person = (id: string, presence = 'available') => ({
  agent_id: id,
  name: `Agent ${id}`,
  presence,
  active_interactions: 0,
});

const floor: Floor = {
  kpis: { waiting: 1, oldest_wait_seconds: 10, service_level: 90, abandoned_today: 0, ai_live: 0, people_live: 0 },
  queues: [queue('q1', 10)],
  live: [],
  people: [person('a1')],
  generated_at: '2026-12-05T10:00:00Z',
};

describe('live floor', () => {
  it('a queue.metrics frame replaces everything but people', () => {
    const next = mergeMetrics(floor, { ...floor, queues: [queue('q1', 30)], generated_at: '2026-12-05T10:00:05Z' });
    expect(next.queues[0].oldest_wait_seconds).toBe(30);
    expect(next.people).toBe(floor.people);
  });

  it('an agent.presence frame replaces that person, or adds them', () => {
    expect(mergePresence(floor, person('a1', 'away')).people).toEqual([person('a1', 'away')]);
    expect(mergePresence(floor, person('a2')).people).toHaveLength(2);
  });

  it('puts SLA breaches first, then long waits, then a spike', () => {
    const alerts = floorAlerts({
      ...floor,
      kpis: { ...floor.kpis, waiting: 5 },
      queues: [queue('near', 50), queue('ok', 5), queue('breach', 90)],
      people: [person('a1')],
    });
    expect(alerts.map((a) => a.id)).toEqual(['breach:breach', 'long:near', 'spike']);
    expect(alerts[0].tone).toBe('critical');
  });

  it('says Live, or how old the numbers are while polling', () => {
    const at = Date.parse(floor.generated_at);
    expect(freshnessLabel(floor.generated_at, at + 20_000, true)).toBe('Live');
    expect(freshnessLabel(floor.generated_at, at + 2_000, false)).toBe('Updated just now');
    expect(freshnessLabel(floor.generated_at, at + 20_000, false)).toBe('Updated 20s ago');
  });
});
