/**
 * Push on the phone (M04, architecture/realtime-and-push.md §3–§6): foreground presentation, taps,
 * the background task and the silent `session.revoked` push. Channels live in channels.ts,
 * registration in registration.ts and the notification buttons in actions.ts.
 */
import { KoraRing } from '@modules/kora-ring';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import * as TaskManager from 'expo-task-manager';
import Constants from 'expo-constants';
import { AppState } from 'react-native';

import { authSession, onSignOutWipe } from '@/lib/auth';
import { deviceSessionIdOf } from '@/lib/auth/claims';
import { haptic } from '@/lib/haptics';
import { usePendingLink } from '@/lib/linking';
import { useRealtimeState } from '@/lib/realtime';
import { Sentry } from '@/lib/telemetry/sentry';
import { refreshWidgets } from '@/lib/widgets';
import { useSession } from '@/stores/session';

import { runBackgroundAction } from './actions';
import { setupChannelsAndCategories } from './channels';
import {
  foregroundPresentation,
  isRevocationOfThisDevice,
  offerActionPath,
  parsePushData,
  pushTarget,
  type PushData,
} from './model';
import { forgetRegistration, registerDevice, sendToken } from './registration';

export * from './model';
export { setAppBadge } from './badge';
export {
  markExplained,
  openNotificationSettings,
  registerDevice,
  requestPushPermission,
  sendTestPush,
  usePermissionStep,
  usePushState,
} from './registration';

export const BACKGROUND_TASK = 'kora.push.background';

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

function schemes(): string[] {
  const scheme = Constants.expoConfig?.scheme;
  return Array.isArray(scheme) ? scheme : scheme ? [scheme] : [];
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
  const done = runBackgroundAction(data, response.actionIdentifier);
  if (!done) return openFromPush(data, response.actionIdentifier);
  // Failure (signed out, offline, already decided) opens the app instead of failing silently (MOB-PUSH-15).
  if (!(await done)) openFromPush(data);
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
    if (data) await runBackgroundAction(data, payload.actionIdentifier);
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
  // Send the token the event carries: calling registerDevice here would ask for the token again,
  // which fires this event again, forever.
  Notifications.addPushTokenListener((token) => {
    const { status, preview } = useSession.getState();
    if (status === 'signedIn' && !preview) void sendToken(token).catch(() => undefined);
  });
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
    forgetRegistration();
    await Notifications.setBadgeCountAsync(0).catch(() => undefined);
    await Notifications.dismissAllNotificationsAsync().catch(() => undefined);
  });
}
