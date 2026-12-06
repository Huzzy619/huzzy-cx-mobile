import * as Haptics from 'expo-haptics';

import { usePreferences } from '@/stores/preferences';

/**
 * The haptic vocabulary (research/mobile/design/principles.md §5). Screens call these, never
 * expo-haptics directly, so the user's setting and the vocabulary stay consistent.
 */
function enabled() {
  return usePreferences.getState().haptics;
}

export const haptic = {
  /** An offer or approval arrived while the app is open. */
  arrival: () => enabled() && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  /** Accept, approve, go available. */
  confirm: () => enabled() && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  /** Decline, reject, dismiss. */
  dismiss: () => enabled() && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  /** SLA breach, supervisor joined the call. */
  warning: () => enabled() && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error: () => enabled() && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  /** Segmented control, picker, toggle. */
  selection: () => enabled() && Haptics.selectionAsync(),
};
