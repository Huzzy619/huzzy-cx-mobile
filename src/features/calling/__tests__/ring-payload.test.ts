import { isRingPush, parseRing, parseRingCancelled } from '../ring-payload';

const push = {
  v: '1',
  type: 'call.ring',
  org: 'org-1',
  ring_id: 'r1',
  id_assignment_id: 'a1',
  id_interaction_id: 'i1',
  caller: 'Kora · Tier 2',
  expires_at: '2026-12-05T10:00:30+00:00',
};

describe('ring payloads', () => {
  it('reads a ring', () => {
    expect(parseRing(push)).toEqual({
      ringId: 'r1',
      org: 'org-1',
      assignmentId: 'a1',
      interactionId: 'i1',
      caller: 'Kora · Tier 2',
      expiresAt: Date.parse('2026-12-05T10:00:30Z'),
    });
  });

  it('defaults the caller and rejects incomplete rings', () => {
    expect(parseRing({ ...push, caller: '' })?.caller).toBe('Kora call');
    expect(parseRing({ ...push, ring_id: '' })).toBeNull();
    expect(parseRing({ ...push, expires_at: 'soon' })).toBeNull();
    expect(parseRing({ ...push, type: 'offer.created' })).toBeNull();
  });

  it('reads a cancellation', () => {
    expect(parseRingCancelled({ type: 'call.ring_cancelled', ring_id: 'r1', reason: 'accepted' })).toEqual({
      ringId: 'r1',
      reason: 'accepted',
    });
    expect(isRingPush({ type: 'call.ring_cancelled' })).toBe(true);
    expect(isRingPush({ type: 'offer.created' })).toBe(false);
  });
});
