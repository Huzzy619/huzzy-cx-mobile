import { resizeFor } from '../attachments';
import {
  offerAnnouncement,
  closedNotice,
  composerMode,
  deliveryOf,
  goTarget,
  needsPushFix,
  ringingLine,
  secondsLeft,
  suggestedDisposition,
  windowLabel,
  type Surface,
} from '../model';

const now = Date.parse('2026-12-04T09:00:00Z');
const surface = (over: Partial<Surface>): Surface => ({
  id: 's',
  kind: 'mobile',
  name: 'Pixel 9',
  push: true,
  current: false,
  ...over,
});

describe('ring surfaces', () => {
  it('names this phone first, then the others', () => {
    expect(
      ringingLine([surface({ kind: 'web', name: 'Chrome on MacBook' }), surface({ current: true, name: 'iPhone' })]),
    ).toBe('Ringing: this phone, Chrome on MacBook');
    expect(ringingLine([])).toBeNull();
    expect(ringingLine(undefined)).toBeNull();
  });

  it('asks for a push fix only when Available here without a token', () => {
    expect(needsPushFix([surface({ current: true, push: false })], 'available')).toBe(true);
    expect(needsPushFix([surface({ current: true, push: false })], 'away')).toBe(false);
    expect(needsPushFix([surface({ current: true })], 'available')).toBe(false);
  });
});

it('counts down to the server expiry, never below zero', () => {
  expect(secondsLeft('2026-12-04T09:00:44.200Z', now)).toBe(45);
  expect(secondsLeft('2026-12-04T08:59:00Z', now)).toBe(0);
  expect(secondsLeft(null, now)).toBe(0);
  expect(secondsLeft('nonsense', now)).toBe(0);
});

describe('24-hour window', () => {
  const open = { window_applies: true, window_open: true, window_expires_at: '2026-12-04T12:20:00Z' };

  it('limits the composer to templates once it closes', () => {
    expect(composerMode(open)).toBe('free');
    expect(composerMode({ ...open, window_open: false })).toBe('template');
    expect(composerMode({ window_applies: false, window_open: false })).toBe('free');
    expect(composerMode(undefined)).toBe('free');
  });

  it('says how long is left, urgent in the last hour', () => {
    expect(windowLabel(open, now)).toEqual({ text: 'Window closes in 3h 20m', urgent: false });
    expect(windowLabel({ ...open, window_expires_at: '2026-12-04T09:45:00Z' }, now)).toEqual({
      text: 'Window closes in 45m',
      urgent: true,
    });
    expect(windowLabel({ ...open, window_open: false }, now)?.text).toBe('24-hour window closed · templates only');
    expect(windowLabel({ window_applies: false, window_open: true }, now)).toBeNull();
  });
});

it('maps provider statuses to delivery states', () => {
  expect(['queued', 'sent', 'delivered', 'read', 'failed', 'undelivered', 'received'].map(deliveryOf)).toEqual([
    'sending',
    'sent',
    'delivered',
    'read',
    'failed',
    'failed',
    'received',
  ]);
});

it('preselects the AI outcome only when it is one of the workspace codes', () => {
  const options = [
    { code: 'resolved', label: 'Resolved', counts_as_resolved: true },
    { code: 'follow_up', label: 'Follow up', counts_as_resolved: false },
  ];
  expect(suggestedDisposition('Follow up', options)).toBe('follow_up');
  expect(suggestedDisposition('follow-up', options)).toBe('follow_up');
  expect(suggestedDisposition('resolved', options)).toBe('resolved');
  expect(suggestedDisposition('refund_issued', options)).toBeNull();
  expect(suggestedDisposition('', options)).toBeNull();
});

it('tells the agent when an offer closed elsewhere, but not for their own actions', () => {
  expect(closedNotice('accepted', false)).toBe('Accepted on another device');
  expect(closedNotice('accepted', true)).toBeNull();
  expect(closedNotice('expired', false)).toBe('Offer expired and went back to the queue');
  expect(closedNotice('busy right now', false)).toBeNull();
});

it('caps photos at 1600 px on the long edge', () => {
  expect(resizeFor(4032, 3024)).toEqual({ width: 1600 });
  expect(resizeFor(3024, 4032)).toEqual({ height: 1600 });
  expect(resizeFor(1200, 900)).toBeNull();
});

describe('go= links (widget button, quick actions)', () => {
  it('accepts only available and away', () => {
    expect(goTarget('available')).toBe('available');
    expect(goTarget('away')).toBe('away');
    expect(goTarget('offline')).toBeNull();
    expect(goTarget(undefined)).toBeNull();
  });
});

describe('offerAnnouncement (M13)', () => {
  it('says the channel, never the customer', () => {
    expect(offerAnnouncement([])).toBeNull();
    expect(offerAnnouncement([{ channel: 'voice' }])).toBe('New call. Answer from the Desk.');
    expect(offerAnnouncement([{ channel: 'whatsapp' }])).toBe('New conversation offer.');
    expect(offerAnnouncement([{ channel: 'voice' }, { channel: 'sms' }])).toBe('2 new offers');
  });
});
