import { KoraRing } from '@modules/kora-ring';
import { KoraWidgets } from '@modules/kora-widgets';

import { onLinkAction } from '@/lib/linking';

import type { CallState } from './machine';
import { hangUp, useCall } from './manager';

/**
 * The call in progress outside the app (M12, MOB-SCOPE-07): a Live Activity on iPhone (lock screen
 * and Dynamic Island) and an ongoing CallStyle notification on Android. Timer, mute state and End.
 * The title is generic, never the caller.
 */
export type LockScreenCall = {
  uuid: string;
  title: string;
  startedAt: number;
  muted: boolean;
  onHold: boolean;
};

export function callTitle(queueName: string | null | undefined): string {
  return queueName ? `${queueName} call` : 'Customer call';
}

/** What the lock screen shows for this call state; null while ringing, connecting or after. */
export function lockScreenCall(state: CallState): LockScreenCall | null {
  const connected = state.phase === 'active' || state.phase === 'reconnecting';
  if (!connected || !state.call || !state.connectedAt) return null;
  return {
    uuid: state.uuid ?? state.call.interactionId,
    title: callTitle(state.call.queueName),
    startedAt: state.connectedAt,
    muted: state.muted,
    onHold: state.onHold,
  };
}

let installed = false;

export function installLockScreenCall() {
  if (installed) return;
  installed = true;

  let shown: LockScreenCall | null = null;
  useCall.subscribe((state) => {
    const next = lockScreenCall(state);
    if (!next) {
      // Android's notification goes with the call's foreground service.
      if (shown) KoraWidgets.endCallActivity();
      shown = null;
      return;
    }
    const isNew = !shown || shown.uuid !== next.uuid;
    const changed = isNew || shown?.muted !== next.muted || shown?.onHold !== next.onHold;
    if (isNew) KoraWidgets.startCallActivity(next);
    else if (changed) KoraWidgets.updateCallActivity(next);
    if (changed) KoraRing.showOngoingCall(next);
    shown = next;
  });

  // The Live Activity's End button opens kora://app/call/end.
  onLinkAction('call.end', () => {
    const { call } = useCall.getState();
    if (!call) return null;
    void hangUp();
    return `/call/${call.interactionId}`;
  });
}
