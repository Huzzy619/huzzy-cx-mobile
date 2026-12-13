import type { Floor } from '../api';
import { detailFor, floorAlerts, freshnessLabel, mergeMetrics, mergePresence } from '../live';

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

  const liveRow = (id: string, queueName: string, agentName: string) =>
    ({ interaction_id: id, queue: queueName, agent_name: agentName }) as Floor['live'][number];
  const busy: Floor = {
    ...floor,
    live: [liveRow('i1', 'Queue q1', 'Agent a1'), liveRow('i2', 'Queue q2', 'Agent a2')],
  };

  it('details a queue or a person with only their own conversations', () => {
    const ofQueue = detailFor(busy, { kind: 'queue', id: 'q1' });
    expect(ofQueue).toMatchObject({ title: 'Queue q1', rows: [{ interaction_id: 'i1' }] });
    expect(ofQueue?.summary).toContain('1 waiting');
    expect(detailFor(busy, { kind: 'person', id: 'a1' })).toMatchObject({
      title: 'Agent a1',
      rows: [{ interaction_id: 'i1' }],
    });
  });

  it('reads the latest numbers, and closes when the queue or person has gone', () => {
    const later = { ...busy, queues: [{ ...queue('q1', 10), waiting: 4 }] };
    expect(detailFor(later, { kind: 'queue', id: 'q1' })?.summary).toContain('4 waiting');
    expect(detailFor(busy, { kind: 'queue', id: 'gone' })).toBeNull();
    expect(detailFor(busy, { kind: 'person', id: 'gone' })).toBeNull();
    expect(detailFor(busy, null)).toBeNull();
  });
});
