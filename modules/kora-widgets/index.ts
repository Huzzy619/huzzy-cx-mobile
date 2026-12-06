import { type EventSubscription, requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * Kora's own native code for widgets and Live Activities (M12). See README.md.
 *
 * Both: write the widget snapshot (app group on iOS, private preferences on Android) and redraw.
 * iOS: the call Live Activity, and the tokens of the queue Live Activities the server starts.
 *
 * Without a native build (Jest, Expo Go) every function is a safe no-op.
 */
type NativeKoraWidgets = {
  writeSnapshot(json: string): void;
  clearSnapshot(): void;
  // iOS
  areActivitiesEnabled(): boolean;
  startCallActivity(title: string, startedAtMs: number, muted: boolean, onHold: boolean): void;
  updateCallActivity(muted: boolean, onHold: boolean): void;
  endCallActivity(): void;
  addListener(event: 'onPushToStartToken', listener: (e: { token: string }) => void): EventSubscription;
  addListener(
    event: 'onQueueActivityToken',
    listener: (e: { activityId: string; token: string }) => void,
  ): EventSubscription;
  addListener(event: 'onQueueActivityDismissed', listener: (e: { activityId: string }) => void): EventSubscription;
};

const native = requireOptionalNativeModule<NativeKoraWidgets>('KoraWidgets');
const ios = Platform.OS === 'ios';
const noSubscription: EventSubscription = { remove: () => undefined };

export const KoraWidgets = {
  available: native !== null,

  writeSnapshot(json: string) {
    native?.writeSnapshot(json);
  },

  clearSnapshot() {
    native?.clearSnapshot();
  },

  /** iOS: the person allows Live Activities for Kora (Settings → Kora). */
  activitiesEnabled(): boolean {
    return ios && native ? native.areActivitiesEnabled() : false;
  },

  startCallActivity(call: { title: string; startedAt: number; muted: boolean; onHold: boolean }) {
    if (ios && native) native.startCallActivity(call.title, call.startedAt, call.muted, call.onHold);
  },

  updateCallActivity(state: { muted: boolean; onHold: boolean }) {
    if (ios && native) native.updateCallActivity(state.muted, state.onHold);
  },

  endCallActivity() {
    if (ios && native) native.endCallActivity();
  },

  /** iOS 17.2+: the token the server uses to start a queue Live Activity on this phone. */
  onPushToStartToken(listener: (token: string) => void): EventSubscription {
    if (!ios || !native) return noSubscription;
    return native.addListener('onPushToStartToken', (event) => listener(event.token));
  },

  /** A queue Live Activity the server started is running; its own token for updates. */
  onQueueActivityToken(listener: (activityId: string, token: string) => void): EventSubscription {
    if (!ios || !native) return noSubscription;
    return native.addListener('onQueueActivityToken', (event) => listener(event.activityId, event.token));
  },

  /** The person swiped a queue Live Activity away. */
  onQueueActivityDismissed(listener: (activityId: string) => void): EventSubscription {
    if (!ios || !native) return noSubscription;
    return native.addListener('onQueueActivityDismissed', (event) => listener(event.activityId));
  },
};
