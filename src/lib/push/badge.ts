import * as Notifications from 'expo-notifications';

/** App icon badge = unread items (MOB-PUSH-30); recomputed on foreground from the inbox. */
export function setAppBadge(count: number) {
  void Notifications.setBadgeCountAsync(Math.max(0, count)).catch(() => undefined);
}
