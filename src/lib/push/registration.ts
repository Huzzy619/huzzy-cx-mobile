/** Notification permission, and registering this phone's push tokens with the API. */
import { KoraRing } from '@modules/kora-ring';
import * as Application from 'expo-application';
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';
import { create } from 'zustand';

import { api } from '@/lib/auth';
import { config } from '@/lib/config';
import { prefsStorage } from '@/lib/storage/kv';
import { useSession } from '@/stores/session';

import { permissionStep, type PermissionState } from './model';

const EXPLAINED_KEY = 'push.explained';

type PushState = {
  permission: PermissionState | null;
  registered: boolean;
  explained: boolean;
};

export const usePushState = create<PushState>(() => ({
  permission: null,
  registered: false,
  explained: prefsStorage.getBoolean(EXPLAINED_KEY) ?? false,
}));

/** What the landing screen should do about notifications (explain sheet, fix-it row, nothing). */
export function usePermissionStep() {
  return usePushState((s) => permissionStep(s.permission, { explained: s.explained }));
}

async function readPermission(): Promise<PermissionState> {
  const status = await Notifications.getPermissionsAsync();
  const permission = { granted: status.granted, canAskAgain: status.canAskAgain };
  usePushState.setState({ permission });
  return permission;
}

/** Called from the explanation sheet's "Turn on" button, never at launch. */
export async function requestPushPermission(): Promise<boolean> {
  markExplained();
  const status = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  usePushState.setState({ permission: { granted: status.granted, canAskAgain: status.canAskAgain } });
  if (status.granted) await registerDevice();
  return status.granted;
}

/** "Not now" on the explanation sheet: don't ask again on this phone; Settings still offers it. */
export function markExplained() {
  prefsStorage.set(EXPLAINED_KEY, true);
  usePushState.setState({ explained: true });
}

export function openNotificationSettings() {
  void Linking.openSettings();
}

/**
 * The registration last sent (or being sent), per token kind. Asking iOS for the token fires the token
 * event again, and foregrounds and session changes ask too: only a new token or organisation is sent.
 */
const registered = new Map<string, string>();

async function putDevice(tokenKind: 'fcm' | 'apns_voip', token: string, nativeKind: 'apns' | 'fcm'): Promise<boolean> {
  const key = `${useSession.getState().principal?.organisationId ?? ''}|${token}`;
  if (registered.get(tokenKind) === key) return true;
  // Claimed before the request, so a token event arriving meanwhile doesn't send it twice.
  registered.set(tokenKind, key);
  let ok = false;
  try {
    const { error } = await api.PUT('/api/v1/notifications/devices', {
      body: {
        token,
        token_kind: tokenKind,
        native_kind: nativeKind,
        bundle_id: Application.applicationId ?? '',
        app_environment: config.appEnv,
        locale: Intl.DateTimeFormat().resolvedOptions().locale,
      },
    });
    ok = !error;
  } finally {
    // Not registered after all (error or offline): the next ask sends it again.
    if (!ok && registered.get(tokenKind) === key) registered.delete(tokenKind);
  }
  return ok;
}

export async function sendToken(token: Notifications.DevicePushToken) {
  if (typeof token.data !== 'string') return;
  // iOS hands us an APNs token; the API converts it to an FCM token (FCM's APNs bridge).
  const ok = await putDevice('fcm', token.data, token.type === 'ios' ? 'apns' : 'fcm');
  usePushState.setState({ registered: ok });
}

/** iOS: the PushKit token that rings this iPhone for voice offers (M08). Sent to Apple directly. */
async function sendVoipToken() {
  const token = KoraRing.voipToken();
  if (token) await putDevice('apns_voip', token, 'apns');
}

/** Native token (FCM on Android, APNs on iOS via FCM's bridge) → PUT /notifications/devices. */
export async function registerDevice(): Promise<void> {
  const { status, preview } = useSession.getState();
  if (status !== 'signedIn' || preview) return;
  // VoIP pushes need no notification permission: CallKit is the permission.
  void sendVoipToken().catch(() => undefined);
  if (!(await readPermission()).granted) return;
  try {
    await sendToken(await Notifications.getDevicePushTokenAsync());
  } catch {
    usePushState.setState({ registered: false });
  }
}

/** Settings → Notifications → "Send test notification" (this phone only). */
export async function sendTestPush(): Promise<{ ok: boolean; message?: string }> {
  const { error } = await api.POST('/api/v1/notifications/devices/test');
  if (!error) return { ok: true };
  const detail = (error as { detail?: string }).detail;
  return { ok: false, message: detail ?? 'The test could not be sent.' };
}

/** On sign-out: the next person on this phone registers again. */
export function forgetRegistration() {
  registered.clear();
  usePushState.setState({ registered: false });
}
