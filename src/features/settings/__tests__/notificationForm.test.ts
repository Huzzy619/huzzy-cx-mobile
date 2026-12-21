import { koraValues, prefsFromKora } from '../notificationForm';
import type { NotificationPrefs } from '../api';

const prefs = {
  sms_opt_out: true,
  email_opt_out: false,
  push_opt_out: false,
  lock_screen_details: true,
  queue_live_activity: false,
  quiet_start: null,
  quiet_end: null,
} as NotificationPrefs;

describe('notification settings as Ask Kora fills them in', () => {
  it('reads opted-out as off', () => {
    expect(koraValues(prefs)).toEqual({ push: true, email: true, sms: false, lockDetails: true, quiet: 'off' });
  });

  it('changes only what Kora names', () => {
    const next = prefsFromKora(prefs, { email: false, quiet: '22:00-07:00' });
    expect(next.email_opt_out).toBe(true);
    expect(next.quiet_start).toBe('22:00');
    expect(next.quiet_end).toBe('07:00');
    expect(next.push_opt_out).toBe(false);
    expect(next.lock_screen_details).toBe(true);
  });

  it('turns quiet hours off', () => {
    const quiet = prefsFromKora(prefs, { quiet: '22:00-07:00' });
    expect(prefsFromKora(quiet, { quiet: 'off' }).quiet_start).toBeNull();
  });
});
