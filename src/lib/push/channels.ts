/** Android channels and the notification buttons, set up once at launch. */
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';

import { ANDROID_CHANNELS, CATEGORIES } from './model';

const IMPORTANCE = {
  max: AndroidImportance.MAX,
  high: AndroidImportance.HIGH,
  default: AndroidImportance.DEFAULT,
  low: AndroidImportance.LOW,
} as const;

export async function setupChannelsAndCategories() {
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
