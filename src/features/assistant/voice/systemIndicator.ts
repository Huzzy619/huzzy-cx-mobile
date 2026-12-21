import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * "Kora is listening" outside the app (AK20): one ongoing notification with End and Mute, shown while
 * the app is in the background and nothing else, so the lock screen carries no conversation (AK20 §9).
 *
 * This is the part that needs only what is installed. Two native pieces are still to come and are
 * listed in the AK20 notes: an Android foreground service of type microphone, which keeps the process
 * and the microphone alive on Android 14+, and an iOS Live Activity.
 */
export type IndicatorAction = 'end' | 'mute';

export type VoiceIndicator = {
  show(state: { muted: boolean }): Promise<void>;
  hide(): Promise<void>;
  onAction(listener: (action: IndicatorAction) => void): () => void;
};

const ID = 'kora-voice';
const CATEGORY = 'kora-voice';

async function allowed(): Promise<boolean> {
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** The notification, through expo-notifications. Silent when notifications are not allowed. */
export const notificationIndicator: VoiceIndicator = {
  async show({ muted }) {
    if (!(await allowed())) return;
    await Notifications.setNotificationCategoryAsync(CATEGORY, [
      { identifier: 'mute', buttonTitle: muted ? 'Unmute' : 'Mute', options: { opensAppToForeground: false } },
      { identifier: 'end', buttonTitle: 'End', options: { opensAppToForeground: false } },
    ]);
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: {
        title: 'Kora is listening',
        body: muted ? 'Muted' : 'Voice mode is on',
        categoryIdentifier: CATEGORY,
        // Android: stays until voice ends. iOS: no sound, no banner.
        sticky: Platform.OS === 'android',
        autoDismiss: false,
        data: { kora_voice: true },
      },
      trigger: null,
    });
  },
  async hide() {
    await Notifications.dismissNotificationAsync(ID).catch(() => undefined);
  },
  onAction(listener) {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      if (response.notification.request.identifier !== ID) return;
      if (response.actionIdentifier === 'end' || response.actionIdentifier === 'mute') {
        listener(response.actionIdentifier);
      }
    });
    return () => subscription.remove();
  },
};
