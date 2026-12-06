/**
 * Push on the phone (M04, architecture/realtime-and-push.md §3–§6): channels and categories,
 * registration with the native FCM/APNs token, foreground presentation, taps, the Acknowledge
 * background action and the silent `session.revoked` push.
 */
import { KoraRing } from '@modules/kora-ring';
import * as Application from 'expo-application';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { router } from 'expo-router';
import * as TaskManager from 'expo-task-manager';
import Constants from 'expo-constants';
import { AppState, Linking, Platform } from 'react-native';
import { create } from 'zustand';

import { idempotencyHeaders } from '@/api/idempotency';
import { api, authSession, ensureBackgroundSession, onSignOutWipe } from '@/lib/auth';
import { deviceSessionIdOf } from '@/lib/auth/claims';
import { config } from '@/lib/config';
import { haptic } from '@/lib/haptics';
import { usePendingLink } from '@/lib/linking';
import { useRealtimeState } from '@/lib/realtime';
import { prefsStorage } from '@/lib/storage/kv';
import { Sentry } from '@/lib/telemetry/sentry';
import { refreshWidgets } from '@/lib/widgets';
import { useSession } from '@/stores/session';

import {
  ANDROID_CHANNELS,
  CATEGORIES,
  foregroundPresentation,
  isApprovalReject,
  isRevocationOfThisDevice,
  NOTIFICATION_REJECT_REASON,
  offerActionPath,
  parsePushData,
  permissionStep,
  pushTarget,
  type PermissionState,
  type PushData,
} from './model';

export * from './model';
export { setAppBadge } from './badge';

export const BACKGROUND_TASK = 'kora.push.background';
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

let toastHandler: (data: PushData, title: string, body: string) => void = () => undefined;
/** The UI decides how a foreground push looks; lib code stays free of UI imports. */
export function setPushToastHandler(handler: typeof toastHandler) {
  toastHandler = handler;
}

type RingPushHandler = (raw: Record<string, unknown>) => Promise<void> | void;
let ringPushHandler: RingPushHandler = () => undefined;
/** Voice-offer rings and their cancellations (M08) go to the calling feature. */
export function setRingPushHandler(handler: RingPushHandler) {
  ringPushHandler = handler;
}

function isRingPush(data: PushData | null) {
  return data?.type === 'call.ring' || data?.type === 'call.ring_cancelled';
}

const IMPORTANCE = {
  max: AndroidImportance.MAX,
  high: AndroidImportance.HIGH,
  default: AndroidImportance.DEFAULT,
  low: AndroidImportance.LOW,
} as const;

async function setupChannelsAndCategories() {
  if (Platform.OS === 'android') {
    await Promise.all(
      ANDROID_CHANNELS.map((channel) =>
        Notifications.setNotificationChannelAsync(channel.id, {
          name: channel.name,
          description: channel.description,
          importance: IMPORTANCE[channel.importance],
          lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
        }),
      ),
    );
  }
  await Promise.all(
    Object.entries(CATEGORIES)
      .filter(([, actions]) => actions.length)
      .map(([id, actions]) =>
        Notifications.setNotificationCategoryAsync(
          id,
          actions.map((action) => ({
            identifier: action.id,
            buttonTitle: action.title,
            options: { opensAppToForeground: action.opensApp, isAuthenticationRequired: !!action.requiresUnlock },
          })),
        ),
      ),
  );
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

async function sendToken(token: string, nativeKind: 'apns' | 'fcm') {
  const { error } = await api.PUT('/api/v1/notifications/devices', {
    body: {
      token,
      token_kind: 'fcm',
      native_kind: nativeKind,
      bundle_id: Application.applicationId ?? '',
      app_environment: config.appEnv,
      locale: Intl.DateTimeFormat().resolvedOptions().locale,
    },
  });
  usePushState.setState({ registered: !error });
}

/** iOS: the PushKit token that rings this iPhone for voice offers (M08). Sent to Apple directly. */
async function sendVoipToken() {
  const token = KoraRing.voipToken();
  if (!token) return;
  await api.PUT('/api/v1/notifications/devices', {
    body: {
      token,
      token_kind: 'apns_voip',
      native_kind: 'apns',
      bundle_id: Application.applicationId ?? '',
      app_environment: config.appEnv,
      locale: Intl.DateTimeFormat().resolvedOptions().locale,
    },
  });
}

/** Native token (FCM on Android, APNs on iOS via FCM's bridge) → PUT /notifications/devices. */
export async function registerDevice(): Promise<void> {
  const { status, preview } = useSession.getState();
  if (status !== 'signedIn' || preview) return;
  // VoIP pushes need no notification permission: CallKit is the permission.
  void sendVoipToken().catch(() => undefined);
  if (!(await readPermission()).granted) return;
  try {
    const token = await Notifications.getDevicePushTokenAsync();
    // iOS hands us an APNs token; the API converts it to an FCM token (FCM's APNs bridge).
    if (typeof token.data === 'string') await sendToken(token.data, token.type === 'ios' ? 'apns' : 'fcm');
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

function schemes(): string[] {
  const scheme = Constants.expoConfig?.scheme;
  return Array.isArray(scheme) ? scheme : scheme ? [scheme] : [];
}

async function acknowledge(data: PushData): Promise<boolean> {
  if (!data.org || !data.inboxId) return false;
  if (!(await ensureBackgroundSession(data.org))) return false;
  const { error } = await api.POST('/api/v1/{organisation_id}/notifications/{item_id}/read', {
    params: { path: { item_id: data.inboxId } },
  });
  return !error;
}

/** Decline from the notification, without opening the app. Same idempotency rules as in-app. */
async function declineFromPush(data: PushData): Promise<boolean> {
  if (!data.org || !data.assignmentId) return false;
  if (!(await ensureBackgroundSession(data.org))) return false;
  const result = await api.POST('/api/v1/{organisation_id}/workspace/offers/{assignment_id}/reject', {
    params: { path: { assignment_id: data.assignmentId } },
    body: { reason: '' },
    headers: idempotencyHeaders({ push: data.assignmentId }),
  });
  // 409/404: already taken or expired — nothing left to decline.
  const status: number = result.response.status;
  return !result.error || status === 409 || status === 404;
}

/**
 * Reject an approval from the notification (M10). The OS runs this only on an unlocked phone,
 * which is the proof: the server gives a reject-only step-up token for it, never an approve one.
 */
async function rejectApprovalFromPush(data: PushData): Promise<boolean> {
  if (!data.org || !data.requestId) return false;
  if (!(await ensureBackgroundSession(data.org))) return false;
  const stepUp = await api.POST('/api/v1/auth/step-up', {
    body: { method: 'device_unlock', scope: 'approval.reject' },
  });
  if (!stepUp.data) return false;
  const result = await api.POST('/api/v1/{organisation_id}/actions/{request_id}/reject', {
    params: { path: { request_id: data.requestId } },
    body: { reason: NOTIFICATION_REJECT_REASON, from_notification: true },
    headers: {
      'X-Kora-Step-Up': stepUp.data.step_up_token,
      ...idempotencyHeaders({ push: data.requestId, decision: 'reject' }),
    },
  });
  return !result.error;
}

function routeAfterUnlock(path: string) {
  if (useSession.getState().locked) {
    const stop = useSession.subscribe((next) => {
      if (next.locked) return;
      stop();
      if (next.status === 'signedIn') router.push(path as never);
    });
    return;
  }
  router.push(path as never);
}

/** A tap (or the Open action): route after lock and auth. Signed out → the pending link waits. */
function openFromPush(data: PushData, actionId = 'open') {
  const { status, preview, principal } = useSession.getState();
  const target = pushTarget(data, {
    organisationId: principal?.organisationId ?? null,
    schemes: schemes(),
    now: Date.now(),
  });
  if (status !== 'signedIn' || preview) {
    usePendingLink.setState({ path: target.path });
    return;
  }
  const offerPath = target.switchOrganisation ? null : offerActionPath(data, actionId, Date.now());
  const path = target.switchOrganisation ? '/switch-organisation' : (offerPath ?? target.path);
  // Locked: the (app) stack isn't mounted under the lock screen; route once unlocked.
  routeAfterUnlock(path);
}

async function handleResponse(response: Notifications.NotificationResponse) {
  const data = parsePushData(response.notification.request.content.data);
  if (!data) return;
  Sentry.addBreadcrumb({ category: 'push', message: 'response', data: { type: data.type, class: data.pushClass } });
  if (response.actionIdentifier === 'acknowledge') {
    // Failure (signed out, offline) opens the app instead of failing silently (MOB-PUSH-15).
    if (!(await acknowledge(data))) openFromPush(data);
    return;
  }
  if (response.actionIdentifier === 'decline') {
    // Failure opens the Desk so the agent can decline there.
    if (!(await declineFromPush(data))) openFromPush(data);
    return;
  }
  if (isApprovalReject(data, response.actionIdentifier)) {
    // Failure (decided already, offline) opens the approval so they can see why.
    if (!(await rejectApprovalFromPush(data))) openFromPush(data);
    return;
  }
  openFromPush(data, response.actionIdentifier);
}

function handleSilent(data: PushData) {
  if (isRevocationOfThisDevice(data, deviceSessionIdOf(authSession.accessToken))) void authSession.refresh();
}

// Background task: Android action taps while killed, and data-only pushes. Defined at module load
// so a headless start finds it.
TaskManager.defineTask<Notifications.NotificationTaskPayload>(BACKGROUND_TASK, async ({ data: payload }) => {
  if (!payload) return Notifications.BackgroundNotificationTaskResult.NoData;
  if ('actionIdentifier' in payload) {
    const data = parsePushData(payload.notification.request.content.data);
    if (data && payload.actionIdentifier === 'acknowledge') await acknowledge(data);
    if (data && payload.actionIdentifier === 'decline') await declineFromPush(data);
    if (data && isApprovalReject(data, payload.actionIdentifier)) await rejectApprovalFromPush(data);
    return Notifications.BackgroundNotificationTaskResult.NewData;
  }
  const raw = (payload as { data?: { dataString?: string } | Record<string, unknown> }).data;
  const body =
    raw && typeof (raw as { dataString?: string }).dataString === 'string'
      ? JSON.parse((raw as { dataString: string }).dataString)
      : raw;
  const data = parsePushData(body);
  if (isRingPush(data)) {
    await ringPushHandler(body);
    return Notifications.BackgroundNotificationTaskResult.NewData;
  }
  if (data?.type === 'session.revoked') {
    // Killed or backgrounded: a refresh with the stored token gets 401 and wipes the phone.
    if (await authSession.hasRefreshToken()) await authSession.refresh();
    return Notifications.BackgroundNotificationTaskResult.NewData;
  }
  return Notifications.BackgroundNotificationTaskResult.NoData;
});

let installed = false;

/** Mount once from the root layout. Asks nothing at launch: permission waits for the landing sheet. */
export function installPush() {
  if (installed) return;
  installed = true;

  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = parsePushData(notification.request.content.data);
      if (isRingPush(data)) {
        // The calling feature rings (or stops ringing); never a banner for these.
        void ringPushHandler(notification.request.content.data as Record<string, unknown>);
        return { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };
      }
      if (data) {
        if (data.type === 'session.revoked') handleSilent(data);
        // Something changed (a breach, an approval): widgets catch up, at most once a minute.
        else void refreshWidgets().catch(() => undefined);
        const look = foregroundPresentation(data, useRealtimeState.getState().state === 'live');
        if (look.toast)
          toastHandler(data, notification.request.content.title ?? '', notification.request.content.body ?? '');
        if (look.haptic) haptic.arrival();
      }
      // In the foreground the app shows its own toast, never a system banner.
      return { shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true };
    },
  });

  void setupChannelsAndCategories().catch(() => undefined);
  void Notifications.registerTaskAsync(BACKGROUND_TASK).catch(() => undefined);
  Notifications.addPushTokenListener(() => void registerDevice());
  KoraRing.onVoipToken(() => void registerDevice());
  Notifications.addNotificationResponseReceivedListener((response) => void handleResponse(response));

  // A tap that cold-started the app: handled once the session has booted.
  let coldStartHandled = false;
  const follow = (s: ReturnType<typeof useSession.getState>) => {
    if (s.status === 'booting') return;
    if (!coldStartHandled) {
      coldStartHandled = true;
      const last = Notifications.getLastNotificationResponse();
      if (last) {
        Notifications.clearLastNotificationResponse();
        void handleResponse(last);
      }
    }
    if (s.status === 'signedIn' && !s.preview) void registerDevice();
  };
  useSession.subscribe((s, prev) => {
    if (s.status !== prev.status || s.principal?.organisationId !== prev.principal?.organisationId) follow(s);
  });
  follow(useSession.getState());

  // Re-check permission when the user comes back from Settings.
  AppState.addEventListener('change', (status) => {
    if (status === 'active' && useSession.getState().status === 'signedIn') void registerDevice();
  });

  onSignOutWipe(async () => {
    usePushState.setState({ registered: false });
    await Notifications.setBadgeCountAsync(0).catch(() => undefined);
    await Notifications.dismissAllNotificationsAsync().catch(() => undefined);
  });
}
