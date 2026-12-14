/**
 * Push payload v1, classes, channels and categories (architecture/realtime-and-push.md §4–§6).
 * Pure: no native imports, so it is unit-tested and shared by the foreground listener and the
 * background task.
 */
import { linkTarget } from '@/lib/linking/paths';

export type PushClass = 'time_sensitive' | 'standard' | 'passive';

export type PushData = {
  v: number;
  type: string;
  pushClass: PushClass;
  org: string | null;
  inboxId: string | null;
  route: string | null;
  deviceSessionId: string | null;
  expiresAt: string | null;
  /** Offer pushes (M06). */
  assignmentId: string | null;
  interactionId: string | null;
  reason: string | null;
  /** Approval pushes (M10). */
  requestId: string | null;
};

const CLASSES: PushClass[] = ['time_sensitive', 'standard', 'passive'];

/** FCM data values are strings; anything malformed or from a newer payload major is ignored. */
export function parsePushData(raw: unknown): PushData | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const str = (key: string) => (typeof data[key] === 'string' && data[key] ? (data[key] as string) : null);
  const v = Number(data.v);
  const type = str('type');
  if (v !== 1 || !type) return null;
  const pushClass = CLASSES.includes(data.class as PushClass) ? (data.class as PushClass) : 'standard';
  return {
    v,
    type,
    pushClass,
    org: str('org'),
    inboxId: str('inbox_id'),
    route: str('route'),
    deviceSessionId: str('device_session_id'),
    expiresAt: str('expires_at'),
    assignmentId: str('id_assignment_id'),
    interactionId: str('id_interaction_id'),
    reason: str('reason'),
    requestId: str('id_request_id'),
  };
}

/** Android channels (MOB-PUSH-11). Created at first launch; `calls` is used from M08. */
export const ANDROID_CHANNELS = [
  { id: 'calls', name: 'Calls', importance: 'max', description: 'Incoming customer calls' },
  { id: 'urgent', name: 'Urgent', importance: 'high', description: 'Offers, approvals and alerts that need you now' },
  { id: 'updates', name: 'Updates', importance: 'default', description: 'Mentions, transfers and finished work' },
  { id: 'digest', name: 'Digest', importance: 'low', description: 'Summaries and billing notices' },
] as const;

export type CategoryAction = { id: string; title: string; opensApp: boolean; requiresUnlock?: boolean };

/** iOS categories / Android actions. */
export const CATEGORIES: Record<string, CategoryAction[]> = {
  ALERT: [
    { id: 'open', title: 'Open', opensApp: true },
    { id: 'acknowledge', title: 'Acknowledge', opensApp: false },
  ],
  // Accept opens the app (the agent must reply); Decline works from the lock screen (M06).
  OFFER_DIGITAL: [
    { id: 'accept', title: 'Accept', opensApp: true },
    { id: 'decline', title: 'Decline', opensApp: false },
  ],
  // Approve is never a notification action: it needs Face ID in the app (M10, MOB-PUSH §4.1).
  // Reject runs in the background, only on an unlocked phone.
  APPROVAL: [
    { id: 'review', title: 'Review', opensApp: true },
    { id: 'reject', title: 'Reject', opensApp: false, requiresUnlock: true },
  ],
  INTERVENTION: [{ id: 'open', title: 'Open', opensApp: true }],
  // Ask Kora plans (AK07): approving needs the plan in front of you, so only Review.
  PLAN: [{ id: 'review', title: 'Review', opensApp: true }],
};

/**
 * Foreground (MOB-PUSH: "in-app toast, not a system banner"): time-sensitive → toast + haptic;
 * standard → toast; passive → badge only. When the socket is live the `notification.toast` frame
 * already showed it, so the push stays silent.
 */
export function foregroundPresentation(data: PushData, socketLive: boolean): { toast: boolean; haptic: boolean } {
  if (data.type === 'session.revoked' || data.pushClass === 'passive' || socketLive)
    return { toast: false, haptic: false };
  return { toast: true, haptic: data.pushClass === 'time_sensitive' };
}

export function isExpired(data: PushData, now: number): boolean {
  if (!data.expiresAt) return false;
  const at = Date.parse(data.expiresAt);
  return Number.isFinite(at) && at <= now;
}

export type PushTarget = { path: string; switchOrganisation: string | null };

/**
 * Where a tapped push lands. A push for another organisation first asks to switch; expired or
 * unknown routes fall back to the notification centre, never a dead end.
 */
export function pushTarget(
  data: PushData,
  context: { organisationId: string | null; schemes: string[]; now: number },
): PushTarget {
  const switchOrganisation =
    data.org && context.organisationId && data.org !== context.organisationId ? data.org : null;
  if (!data.route || isExpired(data, context.now)) return { path: '/notifications', switchOrganisation };
  const target = linkTarget(data.route, [], Array.from(new Set([...context.schemes, 'kora'])));
  const path = target.kind === 'route' ? target.path : '/notifications';
  return { path, switchOrganisation };
}

export type PermissionState = { granted: boolean; canAskAgain: boolean };

/**
 * Permission UX (M04 §1): never ask at launch. After landing, explain first; if the OS will not
 * ask again, show the fix-it row that opens Settings.
 */
export function permissionStep(
  state: PermissionState | null,
  context: { explained: boolean },
): 'register' | 'explain' | 'fix' | 'wait' {
  if (!state) return 'wait';
  if (state.granted) return 'register';
  if (!state.canAskAgain) return 'fix';
  return context.explained ? 'wait' : 'explain';
}

/** The silent revoke push is for this phone only (matched against the token's `dvc`). */
export function isRevocationOfThisDevice(data: PushData, deviceSessionId: string | null): boolean {
  return data.type === 'session.revoked' && !!deviceSessionId && data.deviceSessionId === deviceSessionId;
}

/**
 * Where an offer push's action goes: Accept → the Desk, which accepts once on arrival; an expired
 * offer just opens the Desk. Null for anything that isn't an offer.
 */
export function offerActionPath(data: PushData, actionId: string, now: number): string | null {
  if (data.type !== 'offer.created' || !data.assignmentId) return null;
  if (actionId === 'accept' && !isExpired(data, now)) return `/desk?accept=${encodeURIComponent(data.assignmentId)}`;
  return '/desk';
}

/** Reject from the notification needs the approval it's for; anything else isn't one. */
export function isApprovalReject(data: PushData, actionId: string): boolean {
  return actionId === 'reject' && data.type === 'high_risk_action.pending_approval' && !!data.requestId;
}

export type BackgroundAction = 'acknowledge' | 'decline' | 'rejectApproval';

/** Which background work a notification button asks for; null when it just opens the app. */
export function backgroundAction(data: PushData, actionId: string): BackgroundAction | null {
  if (actionId === 'acknowledge') return 'acknowledge';
  if (actionId === 'decline') return 'decline';
  if (isApprovalReject(data, actionId)) return 'rejectApproval';
  return null;
}

export const NOTIFICATION_REJECT_REASON = 'Rejected from the notification';
