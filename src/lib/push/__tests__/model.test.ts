import {
  ANDROID_CHANNELS,
  backgroundAction,
  CATEGORIES,
  foregroundPresentation,
  isApprovalReject,
  isExpired,
  isRevocationOfThisDevice,
  offerActionPath,
  parsePushData,
  permissionStep,
  pushTarget,
} from '../model';

const raw = {
  v: '1',
  type: 'interaction.overflow',
  class: 'time_sensitive',
  org: 'org-1',
  inbox_id: 'inbox-1',
  route: 'kora://app/interactions/int-1',
  expires_at: '2026-12-04T10:00:00Z',
};
const data = parsePushData(raw)!;
const ctx = { organisationId: 'org-1', schemes: ['kora-dev'], now: Date.parse('2026-12-04T09:00:00Z') };

it('parses payload v1 and rejects other versions or junk', () => {
  expect(data).toMatchObject({ type: 'interaction.overflow', pushClass: 'time_sensitive', inboxId: 'inbox-1' });
  expect(parsePushData({ ...raw, v: '2' })).toBeNull();
  expect(parsePushData({ v: '1' })).toBeNull();
  expect(parsePushData(null)).toBeNull();
  expect(parsePushData({ ...raw, class: 'loud' })?.pushClass).toBe('standard');
});

it('creates the four Android channels and the ALERT actions', () => {
  expect(ANDROID_CHANNELS.map((c) => c.id)).toEqual(['calls', 'urgent', 'updates', 'digest']);
  expect(CATEGORIES.ALERT.find((a) => a.id === 'acknowledge')?.opensApp).toBe(false);
});

it('shows a toast in the foreground only when the socket did not already', () => {
  expect(foregroundPresentation(data, false)).toEqual({ toast: true, haptic: true });
  expect(foregroundPresentation(data, true)).toEqual({ toast: false, haptic: false });
  expect(foregroundPresentation({ ...data, pushClass: 'standard' }, false)).toEqual({ toast: true, haptic: false });
  expect(foregroundPresentation({ ...data, pushClass: 'passive' }, false).toast).toBe(false);
});

it('routes a tap through the link table, whatever the build scheme', () => {
  expect(pushTarget(data, ctx)).toEqual({ path: '/conversations/int-1', switchOrganisation: null });
  expect(pushTarget({ ...data, route: 'kora://app/supervisor/approvals/hra-1' }, ctx).path).toBe('/approvals/hra-1');
  expect(pushTarget({ ...data, route: 'https://evil.example/x' }, ctx).path).toBe('/notifications');
  expect(pushTarget({ ...data, route: null }, ctx).path).toBe('/notifications');
});

it('asks to switch organisation for a push from another one', () => {
  expect(pushTarget({ ...data, org: 'org-2' }, ctx).switchOrganisation).toBe('org-2');
});

it('sends expired pushes to the notification centre', () => {
  expect(isExpired(data, Date.parse('2026-12-04T10:00:01Z'))).toBe(true);
  expect(pushTarget(data, { ...ctx, now: Date.parse('2026-12-04T11:00:00Z') }).path).toBe('/notifications');
});

it('never asks at launch: explain first, then fix-it when the OS will not ask', () => {
  expect(permissionStep(null, { explained: false })).toBe('wait');
  expect(permissionStep({ granted: true, canAskAgain: true }, { explained: false })).toBe('register');
  expect(permissionStep({ granted: false, canAskAgain: true }, { explained: false })).toBe('explain');
  expect(permissionStep({ granted: false, canAskAgain: true }, { explained: true })).toBe('wait');
  expect(permissionStep({ granted: false, canAskAgain: false }, { explained: true })).toBe('fix');
});

it('acts on a revoke push only for this phone', () => {
  const revoke = parsePushData({ v: '1', type: 'session.revoked', device_session_id: 'dvc-1' })!;
  expect(isRevocationOfThisDevice(revoke, 'dvc-1')).toBe(true);
  expect(isRevocationOfThisDevice(revoke, 'dvc-2')).toBe(false);
  expect(isRevocationOfThisDevice(revoke, null)).toBe(false);
});

describe('offer pushes (M06)', () => {
  const offer = parsePushData({
    v: '1',
    type: 'offer.created',
    class: 'time_sensitive',
    org: 'org-1',
    route: 'kora://app/workspace/omnichannel',
    id_assignment_id: 'asg-1',
    id_interaction_id: 'int-1',
    expires_at: '2026-12-04T09:00:45Z',
  })!;

  it('carries the assignment and interaction', () => {
    expect(offer).toMatchObject({ assignmentId: 'asg-1', interactionId: 'int-1' });
  });

  it('Accept opens the Desk and accepts; Decline stays in the background', () => {
    expect(CATEGORIES.OFFER_DIGITAL.map((a) => [a.id, a.opensApp])).toEqual([
      ['accept', true],
      ['decline', false],
    ]);
    expect(offerActionPath(offer, 'accept', ctx.now)).toBe('/desk?accept=asg-1');
  });

  it('an expired offer, a plain tap or a non-offer just opens the Desk (or nothing)', () => {
    expect(offerActionPath(offer, 'accept', Date.parse('2026-12-04T09:05:00Z'))).toBe('/desk');
    expect(offerActionPath(offer, 'expo.modules.notifications.actions.DEFAULT', ctx.now)).toBe('/desk');
    expect(offerActionPath(data, 'accept', ctx.now)).toBeNull();
  });

  it('a tap on the offer routes to the Desk', () => {
    expect(pushTarget(offer, ctx).path).toBe('/desk');
  });
});

describe('approval pushes (M10)', () => {
  const approval = parsePushData({
    v: '1',
    type: 'high_risk_action.pending_approval',
    class: 'time_sensitive',
    org: 'org-1',
    route: 'kora://app/supervisor/approvals/r1',
    id_request_id: 'r1',
  });

  it('Review opens the app; Reject needs an unlocked phone; there is no Approve button', () => {
    expect(CATEGORIES.APPROVAL).toEqual([
      { id: 'review', title: 'Review', opensApp: true },
      { id: 'reject', title: 'Reject', opensApp: false, requiresUnlock: true },
    ]);
    expect(CATEGORIES.APPROVAL.map((action) => action.id)).not.toContain('approve');
    // Ask Kora plans are approved in the app, with the plan in front of you (AK07).
    expect(CATEGORIES.PLAN.map((action) => action.id)).toEqual(['review']);
  });

  it('Reject applies only to an approval push with its request', () => {
    expect(approval?.requestId).toBe('r1');
    expect(approval && isApprovalReject(approval, 'reject')).toBe(true);
    expect(approval && isApprovalReject(approval, 'review')).toBe(false);
    const offer = parsePushData({ v: '1', type: 'offer.created', id_assignment_id: 'a1' });
    expect(offer && isApprovalReject(offer, 'reject')).toBe(false);
  });

  it('Review lands on the approval', () => {
    expect(approval && pushTarget(approval, { organisationId: 'org-1', schemes: ['kora'], now: 0 }).path).toBe(
      '/approvals/r1',
    );
  });
});

it('maps a notification button to its background work, or to opening the app', () => {
  const approval = { ...data, type: 'high_risk_action.pending_approval', requestId: 'r1' };
  expect(backgroundAction(data, 'acknowledge')).toBe('acknowledge');
  expect(backgroundAction(data, 'decline')).toBe('decline');
  expect(backgroundAction(approval, 'reject')).toBe('rejectApproval');
  // Reject means nothing on a push that isn't an approval.
  expect(backgroundAction(data, 'reject')).toBeNull();
  for (const opens of ['open', 'accept', 'review', 'expo.modules.notifications.actions.DEFAULT'])
    expect(backgroundAction(approval, opens)).toBeNull();
});
