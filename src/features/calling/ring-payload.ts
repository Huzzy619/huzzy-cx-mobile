/**
 * Ring push payloads (M08), pure so they are unit-tested. The same fields arrive in an APNs VoIP
 * push (iOS, via CallKit's payload) and an FCM data message (Android). Values are strings.
 */
export type IncomingRing = {
  ringId: string;
  /** The organisation the offer belongs to, so a phone woken by the push can sign in first. */
  org: string | null;
  assignmentId: string;
  interactionId: string;
  /** Lock-screen label, "Kora · <queue>" by default. */
  caller: string;
  expiresAt: number;
};

export type RingCancelled = { ringId: string; reason: string };

function text(raw: Record<string, unknown>, key: string): string | null {
  const value = raw[key];
  return typeof value === 'string' && value ? value : null;
}

export function parseRing(raw: Record<string, unknown>): IncomingRing | null {
  const ringId = text(raw, 'ring_id');
  const assignmentId = text(raw, 'id_assignment_id');
  const interactionId = text(raw, 'id_interaction_id');
  const expiresAt = Date.parse(text(raw, 'expires_at') ?? '');
  if (text(raw, 'type') !== 'call.ring' || !ringId || !assignmentId || !interactionId || Number.isNaN(expiresAt)) {
    return null;
  }
  return {
    ringId,
    org: text(raw, 'org'),
    assignmentId,
    interactionId,
    caller: text(raw, 'caller') ?? 'Kora call',
    expiresAt,
  };
}

export function parseRingCancelled(raw: Record<string, unknown>): RingCancelled | null {
  const ringId = text(raw, 'ring_id');
  if (text(raw, 'type') !== 'call.ring_cancelled' || !ringId) return null;
  return { ringId, reason: text(raw, 'reason') ?? 'cancelled' };
}

export function isRingPush(raw: Record<string, unknown>): boolean {
  const type = text(raw, 'type');
  return type === 'call.ring' || type === 'call.ring_cancelled';
}
