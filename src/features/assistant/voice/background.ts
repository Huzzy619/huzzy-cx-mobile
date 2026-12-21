import { AppState } from 'react-native';

import { useCallBusy } from '@/stores/callBusy';

/**
 * Voice that keeps going with the phone locked or the app minimised (AK20). The room and the chat
 * run in the app, so they carry on while the audio session and (on Android) the foreground service
 * hold the process alive. What changes in the background is that the worker is told, so a session
 * nobody is looking at may stay quiet for 15 minutes before it ends, and that the system shows
 * "Kora is listening" with End and Mute.
 */

/** Calls `onChange(true)` when the app leaves the foreground and `(false)` when it returns. */
export function watchBackground(onChange: (background: boolean) => void) {
  const subscription = AppState.addEventListener('change', (status) => onChange(status !== 'active'));
  return () => subscription.remove();
}

/** Whether the app is in the background right now. */
export function isBackground(): boolean {
  return AppState.currentState !== 'active';
}

/**
 * A customer call ringing or live ends voice mode, and voice mode does not come back by itself when
 * the call ends (ASK-VOICE-90). `end` is called once per call.
 */
export function watchCallConflict(end: () => void) {
  return useCallBusy.subscribe((state, previous) => {
    if (state.busy && !previous.busy) end();
  });
}
