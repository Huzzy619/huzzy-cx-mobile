import { KoraRing, type RingAction } from '@modules/kora-ring';
import { router } from 'expo-router';

import { setRingPushHandler } from '@/lib/push';
import { prefsStorage } from '@/lib/storage/kv';

import { installLockScreenCall } from './lock-screen';
import { answerRing, hangUp, installCalls, receiveRing, rejectRing, stopRinging, toggleMute, useCall } from './manager';
import { parseRing, parseRingCancelled, type IncomingRing } from './ring-payload';

/**
 * How rings reach the call manager (M08):
 * - pushes on both platforms (`call.ring`, `call.ring_cancelled`), also in a headless start;
 * - Answer / Decline on Android's incoming-call notification;
 * - iOS rings come through CallKit instead (see system-call.ts).
 *
 * Installed once at launch from the root layout.
 */
export function installRinging() {
  installCalls();
  installLockScreenCall();
  setRingPushHandler(handleRingPush);
  KoraRing.onRingAction(handleRingAction);
  // Answer tapped while the app wasn't running.
  const launch = KoraRing.takeLaunchAction();
  if (launch) handleRingAction(launch);
}

export function handleRingPush(raw: Record<string, unknown>) {
  const ring = parseRing(raw);
  if (ring) {
    remember(ring);
    receiveRing(ring, { shownBySystem: false });
    return;
  }
  const cancelled = parseRingCancelled(raw);
  if (cancelled) stopRinging({ ringId: cancelled.ringId, reason: cancelled.reason });
}

function handleRingAction(action: RingAction) {
  // The ongoing-call notification's buttons (M12).
  if (action.action === 'hangup') return void hangUp();
  if (action.action === 'mute') return toggleMute();
  restoreIfForgotten(action.uuid);
  if (action.action === 'answer') void answerRing();
  if (action.action === 'decline') void rejectRing();
  if (action.action === 'show') {
    const { call } = useCall.getState();
    if (call) router.push(`/call/${call.interactionId}`);
  }
}

// Android may restart the app between the ring and the tap, losing the ringing state.
// The last ring is kept on the phone so Answer still works.

const LAST_RING_KEY = 'calls.lastRing';

function remember(ring: IncomingRing) {
  prefsStorage.set(LAST_RING_KEY, JSON.stringify(ring));
}

function restoreIfForgotten(uuid: string) {
  if (useCall.getState().ring?.ringId === uuid) return;
  const saved = prefsStorage.getString(LAST_RING_KEY);
  if (!saved) return;
  const ring = JSON.parse(saved) as IncomingRing;
  // The notification is already on screen, so this ring counts as shown.
  if (ring.ringId === uuid) receiveRing(ring, { shownBySystem: true });
}
