import {
  buildSnapshot,
  dayCard,
  fleetCard,
  queueCard,
  signedOutSnapshot,
  widgetKindsFor,
  type WidgetSummary,
} from '../model';

const NOW = Date.UTC(2026, 11, 5, 9, 0);
const queue = {
  queue_id: 'q1',
  queue_name: 'Billing',
  waiting: 9,
  oldest_wait_seconds: 310,
  target_wait_seconds: 60,
  service_level: 71,
  breaching: true,
};
const fleet = {
  conversations: 412,
  ai_resolved_rate: 78.4,
  escalated_rate: 9.1,
  credits_balance: 40,
  credits_low: true,
};
const day = { presence: 'away', handled_today: 12, open_now: 1 };

describe('widget model', () => {
  it('shows each widget only to those allowed to see it', () => {
    expect(widgetKindsFor(['floor:read', 'analytics:read'])).toEqual(['queue', 'fleet']);
    expect(widgetKindsFor(['interactions:action'])).toEqual(['day']);
    expect(widgetKindsFor(['billing:read'])).toEqual([]);
  });

  it('words the queue widget and flags a breach', () => {
    expect(queueCard(queue, 'kora')).toEqual({
      title: 'Billing',
      value: '9 waiting',
      detail: 'Longest 5m 10s · 71% in target',
      alert: 'Past target',
      link: 'kora://app/supervisor?from=widget&kind=queue',
    });
    const quiet = queueCard(
      { ...queue, waiting: 0, oldest_wait_seconds: null, service_level: null, breaching: false },
      'kora',
    );
    expect(quiet.detail).toBe('No one waiting · — in target');
    expect(quiet.alert).toBeNull();
  });

  it('words the fleet widget and warns on low credits', () => {
    const card = fleetCard(fleet, 'kora-dev');
    expect(card.value).toBe('78% AI resolved');
    expect(card.detail).toBe('9% escalated · 412 conversations');
    expect(card.alert).toBe('Credits low');
    expect(card.link).toBe('kora-dev://app?from=widget&kind=fleet');
    expect(fleetCard({ ...fleet, credits_low: null, credits_balance: null }, 'kora').alert).toBeNull();
  });

  it('offers Go available only when the agent is not available', () => {
    const away = dayCard(day, 'kora', 'k3y');
    expect(away.value).toBe('12 handled');
    expect(away.detail).toBe('Away · 1 open now');
    // The link key lets the button act (M13); the app ignores go= without it.
    expect(away.action).toEqual({
      label: 'Go available',
      link: 'kora://app/workspace/omnichannel?go=available&k=k3y&from=widget&kind=day',
    });
    expect(dayCard({ ...day, presence: 'available', open_now: 0 }, 'kora').action).toBeUndefined();
  });

  it('builds one snapshot with only the widgets that answered', () => {
    const summaries: WidgetSummary[] = [
      { kind: 'queue', generated_at: '', queue },
      { kind: 'day', generated_at: '', day },
    ];
    const snapshot = buildSnapshot(summaries, 'kora', NOW, 'k3y');
    expect(snapshot).toMatchObject({ v: 1, signedIn: true, updatedAt: NOW, appLink: 'kora://app', linkKey: 'k3y' });
    expect(Object.keys(snapshot.widgets)).toEqual(['queue', 'day']);
  });

  it('never carries more than worded, aggregate fields', () => {
    const snapshot = buildSnapshot([{ kind: 'queue', generated_at: '', queue }], 'kora', NOW);
    expect(Object.keys(snapshot.widgets.queue ?? {}).sort()).toEqual(['alert', 'detail', 'link', 'title', 'value']);
    expect(JSON.stringify(snapshot)).not.toMatch(/q1/);
  });

  it('says "Sign in" after sign-out', () => {
    expect(signedOutSnapshot('kora', NOW)).toEqual({
      v: 1,
      signedIn: false,
      updatedAt: NOW,
      appLink: 'kora://app',
      widgets: {},
    });
  });
});
