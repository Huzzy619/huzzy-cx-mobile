import { type EventSubscription, requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * Kora's own native code for ringing (M08, MOB-DEC-44). See README.md.
 *
 * iOS: PushKit. The VoIP push is reported to CallKit in native code before JavaScript runs
 *      (Apple's rule); JavaScript only reads the VoIP token and whether CallKit is allowed here.
 * Android: the incoming-call notification (full-screen, Answer / Decline) and the checks behind
 *      "Make sure calls ring".
 *
 * Without a native build (Jest, Expo Go) every function is a safe no-op.
 */
/**
 * show = the locked phone opened the app on its ringing screen (full-screen intent).
 * hangup / mute = buttons on the ongoing-call notification (M12).
 */
type RingAction = { action: 'answer' | 'decline' | 'show' | 'hangup' | 'mute'; uuid: string };

type NativeKoraRing = {
  // iOS
  getVoipToken(): string | null;
  isCallKitAvailable(): boolean;
  // Android
  showIncomingCall(uuid: string, caller: string, timeoutMs: number): void;
  dismissIncomingCall(uuid: string): void;
  showOngoingCall(uuid: string, title: string, startedAtMs: number, muted: boolean): void;
  takeLaunchAction(): RingAction | null;
  releaseLockScreen(): void;
  canUseFullScreenIntent(): boolean;
  isIgnoringBatteryOptimizations(): boolean;
  openFullScreenIntentSettings(): void;
  openBatteryOptimizationSettings(): void;
  // Events
  addListener(event: 'onVoipToken', listener: (e: { token: string }) => void): EventSubscription;
  addListener(event: 'onRingAction', listener: (e: RingAction) => void): EventSubscription;
};

const native = requireOptionalNativeModule<NativeKoraRing>('KoraRing');
const ios = Platform.OS === 'ios';
const android = Platform.OS === 'android';
const noSubscription: EventSubscription = { remove: () => undefined };

export const KoraRing = {
  available: native !== null,

  /** iOS: the PushKit token, once iOS has issued it. */
  voipToken(): string | null {
    return ios && native ? native.getVoipToken() : null;
  },

  /** iOS: false where Apple disables CallKit (mainland China); rings then come as notifications. */
  callKitAvailable(): boolean {
    return ios && native ? native.isCallKitAvailable() : false;
  },

  onVoipToken(listener: (token: string) => void): EventSubscription {
    if (!ios || !native) return noSubscription;
    return native.addListener('onVoipToken', (event) => listener(event.token));
  },

  /** Android: the full-screen incoming-call notification. */
  showIncomingCall(uuid: string, caller: string, expiresAt: number) {
    if (android && native) native.showIncomingCall(uuid, caller, Math.max(expiresAt - Date.now(), 1000));
  },

  dismissIncomingCall(uuid: string) {
    if (android && native) native.dismissIncomingCall(uuid);
  },

  /**
   * Android: the call in progress as an ongoing CallStyle notification (timer, Mute, Hang up).
   * Replaces CallKeep's foreground notification; it goes when the call's service stops.
   */
  showOngoingCall(call: { uuid: string; title: string; startedAt: number; muted: boolean }) {
    if (android && native) native.showOngoingCall(call.uuid, call.title, call.startedAt, call.muted);
  },

  /** Android: Answer / Decline tapped on the notification. */
  onRingAction(listener: (action: RingAction) => void): EventSubscription {
    if (!android || !native) return noSubscription;
    return native.addListener('onRingAction', listener);
  },

  /** Android: Answer that cold-started the app (read once). */
  takeLaunchAction(): RingAction | null {
    return android && native ? native.takeLaunchAction() : null;
  },

  /** Android: after the ring or call, the app goes back behind the lock screen. */
  releaseLockScreen() {
    if (android && native) native.releaseLockScreen();
  },

  canUseFullScreenIntent(): boolean {
    return android && native ? native.canUseFullScreenIntent() : true;
  },

  isIgnoringBatteryOptimizations(): boolean {
    return android && native ? native.isIgnoringBatteryOptimizations() : true;
  },

  openFullScreenIntentSettings() {
    if (android && native) native.openFullScreenIntentSettings();
  },

  openBatteryOptimizationSettings() {
    if (android && native) native.openBatteryOptimizationSettings();
  },
};

export type { RingAction };
