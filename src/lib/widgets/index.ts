import { KoraWidgets } from '@modules/kora-widgets';
import * as Application from 'expo-application';
import * as BackgroundTask from 'expo-background-task';
import Constants from 'expo-constants';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';

import { api, ensureBackgroundPrincipal, onSignOutWipe } from '@/lib/auth';
import { config } from '@/lib/config';
import { noteDiagnostic } from '@/lib/diagnostics';
import { linkKey } from '@/lib/linking/link-key';
import { prefsStorage } from '@/lib/storage/kv';
import { useSession, type Principal } from '@/stores/session';

import { buildSnapshot, signedOutSnapshot, widgetKindsFor, type WidgetKind, type WidgetSummary } from './model';

export type { WidgetKind } from './model';

/**
 * The bridge between the app and its widgets and Live Activities (M12, MOB-SCOPE-06…08).
 *
 * The app fetches the widget summaries and writes one snapshot after Home and Floor refresh, on
 * a push, when it comes to the foreground and every 15 minutes in the background. Sign-out and
 * switching organisation replace it with "Sign in to Kora".
 */

// Widget summaries are cacheable for 60 s on the server; asking more often gains nothing.
const MIN_GAP_MS = 60_000;
const BACKGROUND_TASK = 'kora.widgets.refresh';

let lastRefresh = 0;
let inFlight: Promise<void> | null = null;

function scheme(): string {
  const value = Constants.expoConfig?.scheme;
  return (Array.isArray(value) ? value[0] : value) ?? 'kora';
}

// The queue the supervisor chose for the queue widget (long-press on the Floor); else the busiest.
const QUEUE_KEY = 'widgets.queueId';

export function setWidgetQueue(queueId: string | null) {
  if (queueId) prefsStorage.set(QUEUE_KEY, queueId);
  else prefsStorage.remove(QUEUE_KEY);
  void refreshWidgets({ force: true }).catch(() => undefined);
}

async function fetchSummary(kind: WidgetKind): Promise<WidgetSummary | null> {
  const queueId = kind === 'queue' ? prefsStorage.getString(QUEUE_KEY) : undefined;
  const { data, response } = await api.GET('/api/v1/{organisation_id}/mobile/widgets/summary', {
    params: { query: { kind, queue_id: queueId } },
  });
  if (queueId && response.status === 404) {
    // The chosen queue is gone: back to the busiest one.
    prefsStorage.remove(QUEUE_KEY);
    return fetchSummary(kind);
  }
  return data ?? null;
}

function signedInPrincipal(): Principal | null {
  const { status, preview, principal } = useSession.getState();
  return status === 'signedIn' && !preview ? principal : null;
}

/**
 * Fetch what this person's widgets show and write the snapshot. At most once a minute unless
 * forced. When every request fails (offline) the old snapshot stays; widgets mark it stale.
 */
export function refreshWidgets(options: { force?: boolean; principal?: Principal | null } = {}): Promise<void> {
  const principal = options.principal ?? signedInPrincipal();
  if (!KoraWidgets.available || !principal) return Promise.resolve();
  if (inFlight) return inFlight;
  if (!options.force && Date.now() - lastRefresh < MIN_GAP_MS) return Promise.resolve();
  lastRefresh = Date.now();

  inFlight = (async () => {
    const kinds = widgetKindsFor(principal.permissions);
    const results = await Promise.all(kinds.map((kind) => fetchSummary(kind).catch(() => null)));
    const summaries = results.filter((summary): summary is WidgetSummary => summary !== null);
    if (kinds.length > 0 && summaries.length === 0) return;
    KoraWidgets.writeSnapshot(JSON.stringify(buildSnapshot(summaries, scheme(), Date.now(), linkKey())));
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** Widgets say "Sign in to Kora": on sign-out and before showing another organisation. */
export function clearWidgets() {
  lastRefresh = 0;
  prefsStorage.remove(QUEUE_KEY);
  KoraWidgets.writeSnapshot(JSON.stringify(signedOutSnapshot(scheme(), Date.now())));
}

// --- Background refresh -------------------------------------------------------------------

// Defined at module load so a background start finds it.
TaskManager.defineTask(BACKGROUND_TASK, async () => {
  try {
    const principal = await ensureBackgroundPrincipal();
    if (principal) await refreshWidgets({ force: true, principal });
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

// --- Queue Live Activities (iOS) ----------------------------------------------------------

let startToken: string | null = null;

/** The phone's push-to-start token, for supervisors only (the server checks the opt-in). */
async function sendStartToken() {
  const principal = signedInPrincipal();
  if (!startToken || !principal?.permissions.includes('floor:read')) return;
  await api.PUT('/api/v1/notifications/devices', {
    body: {
      token: startToken,
      token_kind: 'live_activity',
      native_kind: 'apns',
      bundle_id: Application.applicationId ?? '',
      app_environment: config.appEnv,
      locale: Intl.DateTimeFormat().resolvedOptions().locale,
    },
  });
}

function installQueueActivities() {
  KoraWidgets.onPushToStartToken((token) => {
    startToken = token;
    void sendStartToken().catch(() => undefined);
  });
  KoraWidgets.onQueueActivityToken((activityId, token) => {
    noteDiagnostic('live activity started');
    void api
      .POST('/api/v1/notifications/live-activities/{activity_id}/token', {
        params: { path: { activity_id: activityId } },
        body: { token },
      })
      .catch(() => undefined);
  });
  KoraWidgets.onQueueActivityDismissed((activityId) => {
    void api
      .POST('/api/v1/notifications/live-activities/{activity_id}/end', {
        params: { path: { activity_id: activityId } },
      })
      .catch(() => undefined);
  });
}

// --- Install ---------------------------------------------------------------------------------

let installed = false;

/** Mount once from the root layout. */
export function installWidgets() {
  if (installed || !KoraWidgets.available) return;
  installed = true;

  installQueueActivities();
  onSignOutWipe(() => {
    clearWidgets();
    void BackgroundTask.unregisterTaskAsync(BACKGROUND_TASK).catch(() => undefined);
  });

  useSession.subscribe((s, prev) => {
    const switched = prev.principal?.organisationId && s.principal?.organisationId !== prev.principal.organisationId;
    if (switched) clearWidgets();
    const signedIn = s.status === 'signedIn' && !s.preview;
    if (signedIn && (switched || prev.status !== 'signedIn')) {
      void refreshWidgets({ force: true }).catch(() => undefined);
      void sendStartToken().catch(() => undefined);
      void BackgroundTask.registerTaskAsync(BACKGROUND_TASK, { minimumInterval: 15 }).catch(() => undefined);
    }
  });

  AppState.addEventListener('change', (status) => {
    if (status === 'active') void refreshWidgets().catch(() => undefined);
  });
}
