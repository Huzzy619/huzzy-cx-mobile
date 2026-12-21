import { quietValue, withQuiet, type NotificationPrefs } from './api';

type Values = Record<string, string | number | boolean>;

/** The notification settings as the plain values Ask Kora fills in (AK21): "on" is the opposite of "opted out". */
export function koraValues(prefs: NotificationPrefs): Values {
  return {
    push: !prefs.push_opt_out,
    email: !prefs.email_opt_out,
    sms: !prefs.sms_opt_out,
    lockDetails: prefs.lock_screen_details,
    quiet: quietValue(prefs),
  };
}

/** The settings after applying what Ask Kora set; fields it didn't name stay as they are. */
export function prefsFromKora(prefs: NotificationPrefs, values: Values): NotificationPrefs {
  let next = { ...prefs };
  if ('push' in values) next.push_opt_out = !values.push;
  if ('email' in values) next.email_opt_out = !values.email;
  if ('sms' in values) next.sms_opt_out = !values.sms;
  if ('lockDetails' in values) next.lock_screen_details = Boolean(values.lockDetails);
  if ('quiet' in values) next = withQuiet(next, String(values.quiet));
  return next;
}
