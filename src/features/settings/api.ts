import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { completeSignIn } from '@/lib/auth';
import { useSession } from '@/stores/session';

export type Device = components['schemas']['DeviceOut'];
export type MfaFactor = components['schemas']['MfaFactorOut'];

function userId() {
  return useSession.getState().principal?.userId ?? '';
}

export function useDevices() {
  const id = useSession((s) => s.principal?.userId ?? '');
  return useQuery({
    queryKey: qk.devices(id),
    queryFn: async () => unwrap(await api.GET('/api/v1/auth/devices')),
    enabled: Boolean(id),
  });
}

export function useRevokeDevice() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (deviceId: string) =>
      unwrap(await api.DELETE('/api/v1/auth/devices/{device_id}', { params: { path: { device_id: deviceId } } })),
    onSuccess: () => client.invalidateQueries({ queryKey: qk.devices(userId()) }),
  });
}

export function useMfaStatus() {
  const id = useSession((s) => s.principal?.userId ?? '');
  return useQuery({
    queryKey: qk.mfa(id),
    queryFn: async () => unwrap(await api.GET('/api/v1/auth/me/mfa')),
    enabled: Boolean(id),
  });
}

/** Changing the password signs out every other device; this phone gets fresh tokens. */
export async function changePassword(currentPassword: string, newPassword: string) {
  const tokens = unwrap(
    await api.POST('/api/v1/auth/password', {
      body: { current_password: currentPassword, new_password: newPassword },
    }),
  );
  await completeSignIn(tokens);
}

export async function startTotpSetup() {
  return unwrap(await api.POST('/api/v1/auth/me/mfa/totp/setup'));
}

export async function confirmTotp(code: string) {
  return unwrap(await api.POST('/api/v1/auth/me/mfa/totp/confirm', { body: { code } }));
}

/** "iPhone 16 · Kora 1.2.0" / "Chrome on macOS". */
export function deviceSubtitle(device: Device, now = Date.now()): string {
  const seen = Date.parse(device.last_seen_at);
  const minutes = Math.round((now - seen) / 60_000);
  const ago =
    minutes < 2
      ? 'Active now'
      : minutes < 60
        ? `${minutes}m ago`
        : minutes < 1440
          ? `${Math.round(minutes / 60)}h ago`
          : `${Math.round(minutes / 1440)}d ago`;
  const app = device.kind === 'mobile' && device.app_version ? ` · Kora ${device.app_version}` : '';
  return `${device.current ? 'This device' : ago}${app}`;
}

// --- Notifications (M04, MOB-SCR-43) -------------------------------------------

export type NotificationPrefs = components['schemas']['PreferenceOut'];
export type NotificationPrefsIn = components['schemas']['PreferenceIn'];

export function useNotificationPrefs() {
  const org = useSession((s) => s.principal?.organisationId ?? '');
  return useQuery({
    queryKey: qk.notificationPrefs(org),
    queryFn: async () => unwrap(await api.GET('/api/v1/{organisation_id}/notifications/preferences')),
    enabled: Boolean(org),
  });
}

/** Optimistic: toggles flip at once and roll back if the server refuses. */
export function useSaveNotificationPrefs() {
  const client = useQueryClient();
  const org = useSession((s) => s.principal?.organisationId ?? '');
  const key = qk.notificationPrefs(org);
  return useMutation({
    mutationFn: async (next: NotificationPrefs) =>
      unwrap(await api.PUT('/api/v1/{organisation_id}/notifications/preferences', { body: prefsBody(next) })),
    onMutate: async (next) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<NotificationPrefs>(key);
      client.setQueryData(key, next);
      return { previous };
    },
    onError: (_e, _next, context) => context?.previous && client.setQueryData(key, context.previous),
    onSuccess: (saved) => client.setQueryData(key, saved),
  });
}

export function prefsBody(prefs: NotificationPrefs): NotificationPrefsIn {
  return {
    sms_opt_out: prefs.sms_opt_out,
    email_opt_out: prefs.email_opt_out,
    push_opt_out: prefs.push_opt_out,
    lock_screen_details: prefs.lock_screen_details,
    queue_live_activity: prefs.queue_live_activity,
    quiet_start: prefs.quiet_start,
    quiet_end: prefs.quiet_end,
  };
}

/** Quiet-hours presets; the value is "start-end" or "off". */
export const QUIET_PRESETS = [
  { value: 'off', label: 'Off' },
  { value: '22:00-07:00', label: '10pm–7am' },
  { value: '20:00-08:00', label: '8pm–8am' },
  { value: '18:00-09:00', label: '6pm–9am' },
] as const;

export function quietValue(prefs: Pick<NotificationPrefs, 'quiet_start' | 'quiet_end'>): string {
  return prefs.quiet_start && prefs.quiet_end ? `${prefs.quiet_start}-${prefs.quiet_end}` : 'off';
}

export function withQuiet<T extends NotificationPrefs>(prefs: T, value: string): T {
  if (value === 'off') return { ...prefs, quiet_start: null, quiet_end: null };
  const [start, end] = value.split('-');
  return { ...prefs, quiet_start: start, quiet_end: end };
}
