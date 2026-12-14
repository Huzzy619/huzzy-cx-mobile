import { isPersistable, qk } from '@/api/query-keys';

import { gapWork, routeFrame } from '../frame-routes';

const ctx = { organisationId: 'org-1', deviceSessionId: 'dev-1' };

describe('routeFrame', () => {
  it('toast refreshes the inbox and shows a toast', () => {
    expect(routeFrame({ type: 'notification.toast', payload: { title: 'T', body: 'B' } }, ctx)).toEqual({
      invalidate: [qk.notifications('org-1')],
      effects: [{ kind: 'toast', title: 'T', body: 'B' }],
    });
  });

  it('interaction.updated refreshes the record, its open replay, the desk thread and the lists', () => {
    expect(routeFrame({ type: 'interaction.updated', payload: { interaction_id: 'i1' } }, ctx).invalidate).toEqual([
      qk.interaction('org-1', 'i1'),
      ['org', 'org-1', 'replay', 'i1'],
      ['org', 'org-1', 'desk', 'thread', 'i1'],
      qk.interactions('org-1'),
    ]);
  });

  it('a new daily insights digest refreshes every insights query', () => {
    expect(routeFrame({ type: 'assistant.insight.ready', payload: { date: '2026-12-13' } }, ctx).invalidate).toEqual([
      ['org', 'org-1', 'insights'],
    ]);
  });

  it('offers and interventions', () => {
    expect(routeFrame({ type: 'offer.created', payload: {} }, ctx).invalidate).toEqual([qk.offers('org-1')]);
    expect(routeFrame({ type: 'intervention.ended', payload: { interaction_id: 'i' } }, ctx).invalidate).toEqual([
      qk.interventions('org-1'),
      qk.interaction('org-1', 'i'),
    ]);
  });

  it('a closed offer refreshes the list and says why (expiry is its own frame)', () => {
    expect(routeFrame({ type: 'offer.cancelled', payload: { assignment_id: 'a1', reason: 'accepted' } }, ctx)).toEqual({
      invalidate: [qk.offers('org-1')],
      effects: [{ kind: 'offerClosed', assignmentId: 'a1', reason: 'accepted' }],
    });
    expect(
      routeFrame({ type: 'offer.expired', payload: { assignment_id: 'a1', reason: 'timeout' } }, ctx).effects,
    ).toEqual([{ kind: 'offerClosed', assignmentId: 'a1', reason: 'expired' }]);
    expect(routeFrame({ type: 'offer.cancelled', payload: {} }, ctx).effects).toEqual([]);
  });

  it('a stopped ring tells the call manager (M08)', () => {
    expect(
      routeFrame({ type: 'call.ring_cancelled', payload: { assignment_id: 'a1', reason: 'accepted' } }, ctx),
    ).toEqual({ invalidate: [], effects: [{ kind: 'ringCancelled', assignmentId: 'a1', reason: 'accepted' }] });
  });

  it('live floor frames carry their numbers to the floor (M09)', () => {
    const metrics = { kpis: {}, queues: [], live: [], generated_at: 'now' };
    expect(routeFrame({ type: 'queue.metrics', payload: metrics }, ctx).effects).toEqual([
      { kind: 'floorMetrics', metrics },
    ]);
    expect(routeFrame({ type: 'agent.presence', payload: { agent_id: 'a1' } }, ctx).effects).toEqual([
      { kind: 'agentPresence', person: { agent_id: 'a1' } },
    ]);
  });

  it('intervention frames tell the agent’s call what the supervisor is doing (M09)', () => {
    const started = routeFrame(
      { type: 'intervention.changed', payload: { interaction_id: 'i1', mode: 'whisper' } },
      ctx,
    );
    expect(started.effects).toEqual([{ kind: 'supervisor', interactionId: 'i1', mode: 'whisper' }]);
    const ended = routeFrame({ type: 'intervention.ended', payload: { interaction_id: 'i1', mode: 'whisper' } }, ctx);
    expect(ended.effects).toEqual([{ kind: 'supervisor', interactionId: 'i1', mode: null }]);
    expect(routeFrame({ type: 'interaction.taken_over', payload: { interaction_id: 'i1' } }, ctx).effects).toEqual([
      { kind: 'takenOver', interactionId: 'i1' },
    ]);
  });

  it('approval frames refresh approvals; a new one shows a toast (M10)', () => {
    const created = routeFrame(
      { type: 'approval.created', payload: { id: 'r1', code: 'refund', amount: '45000.00', currency: 'NGN' } },
      ctx,
    );
    expect(created.invalidate).toEqual([['org', 'org-1', 'approvals']]);
    expect(created.effects).toEqual([{ kind: 'toast', title: 'Approval requested', body: 'Refund of ₦45,000' }]);
    const decided = routeFrame({ type: 'approval.decided', payload: { id: 'r1', status: 'approved' } }, ctx);
    expect(decided.invalidate).toEqual([['org', 'org-1', 'approvals']]);
    expect(decided.effects).toEqual([]);
  });

  it('session.revoked checks the session only for this device', () => {
    expect(routeFrame({ type: 'session.revoked', payload: { device_session_id: 'dev-1' } }, ctx).effects).toEqual([
      { kind: 'checkSession' },
    ]);
    expect(routeFrame({ type: 'session.revoked', payload: { device_session_id: 'other' } }, ctx).effects).toEqual([]);
  });

  it('unknown frames do nothing', () => {
    expect(routeFrame({ type: 'brand.new', payload: {} }, ctx)).toEqual({ invalidate: [], effects: [] });
  });

  it('a gap refetches everything in the organisation', () => {
    expect(gapWork(ctx).invalidate).toEqual([['org', 'org-1']]);
  });
});

describe('isPersistable', () => {
  it.each([
    [qk.notifications('o'), true],
    [qk.interaction('o', 'i'), true],
    [qk.offers('o'), false],
    [qk.interventions('o'), false],
    [qk.devices('u'), false],
    [qk.mobileConfig(), true],
  ])('%j → %s', (key, expected) => expect(isPersistable(key)).toBe(expected));
});
