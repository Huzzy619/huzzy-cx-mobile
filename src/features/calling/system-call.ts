import { KoraRing } from '@modules/kora-ring';
import { Platform } from 'react-native';
import RNCallKeep, { AudioSessionCategoryOption, AudioSessionMode, CONSTANTS } from 'react-native-callkeep';
import { RTCAudioSession } from '@livekit/react-native-webrtc';

/**
 * The system call UI (CallKit on iOS, self-managed ConnectionService on Android), behind a small
 * interface so the M07 spike can swap `react-native-callkeep` for a custom module without
 * touching the call manager (calling.md §5). Every platform difference lives in this file.
 *
 * Calls accepted from the Desk are reported as outgoing calls that connect straight away.
 * Rings (M08) differ per platform:
 * - iOS: native code reports the ring to CallKit from the VoIP push; we hear about it through
 *   `onIncomingShown` and CallKit's Answer / Decline.
 * - Android: we show Kora's own incoming-call notification; once answered, the call is reported
 *   to ConnectionService like a Desk accept.
 */
export type SystemEndReason = 'local' | 'remote' | 'failed' | 'answered_elsewhere' | 'declined' | 'missed';

export type SystemCallHandlers = {
  /** Hang-up or Decline from the lock screen, headset or system UI. */
  onEnd: (uuid: string) => void;
  /** iOS: Answer on the CallKit screen. */
  onAnswer: (uuid: string) => void;
  /** iOS: CallKit is showing a ring from a VoIP push; the push payload comes with it. */
  onIncomingShown: (uuid: string, payload: Record<string, unknown>) => void;
  onMute: (uuid: string, muted: boolean) => void;
  /** The OS held or released our call (e.g. a cellular call), or the user tapped hold there. */
  onHold: (uuid: string, held: boolean) => void;
  onDtmf: (uuid: string, digits: string) => void;
  onAudioRoute: (route: string) => void;
};

export interface SystemCall {
  setup(handlers: SystemCallHandlers): Promise<void>;
  /** A Desk accept: report an outgoing call that is connecting. */
  start(uuid: string, label: string): void;
  /** Show a ring (Android only; iOS rings from native code). */
  showIncoming(uuid: string, caller: string, expiresAt: number): void;
  /** The ring was answered; Android now reports the call to ConnectionService. */
  answered(uuid: string, label: string): void;
  connected(uuid: string, incoming: boolean): void;
  end(uuid: string, reason: SystemEndReason): void;
  setMuted(uuid: string, muted: boolean): void;
  setOnHold(uuid: string, held: boolean): void;
}

const END_REASON = {
  remote: CONSTANTS.END_CALL_REASONS.REMOTE_ENDED,
  failed: CONSTANTS.END_CALL_REASONS.FAILED,
  answered_elsewhere: CONSTANTS.END_CALL_REASONS.ANSWERED_ELSEWHERE,
  missed: CONSTANTS.END_CALL_REASONS.MISSED,
} as const;

const isIOS = Platform.OS === 'ios';

class CallKeepSystemCall implements SystemCall {
  private ready = false;
  // Our own setOnHold / setMuted calls echo back as events; those echoes are ignored.
  private echo = new Map<string, boolean>();

  async setup(handlers: SystemCallHandlers) {
    if (this.ready) return;
    await RNCallKeep.setup({
      ios: {
        appName: 'Kora',
        // MOB-CALL-32: calls are work, not personal history.
        includesCallsInRecents: false,
        maximumCallGroups: '1',
        maximumCallsPerCallGroup: '1',
        audioSession: {
          categoryOptions: AudioSessionCategoryOption.allowBluetooth + AudioSessionCategoryOption.allowBluetoothA2DP,
          mode: AudioSessionMode.voiceChat,
        },
      },
      android: {
        alertTitle: 'Calls',
        alertDescription: 'Kora shows customer calls in your phone’s call screen.',
        cancelButton: 'Cancel',
        okButton: 'OK',
        additionalPermissions: [],
        selfManaged: true,
        foregroundService: {
          channelId: 'calls',
          channelName: 'Calls',
          notificationTitle: 'Kora call in progress',
          // phoneCall (4) + microphone (128).
          foregroundServiceType: 132,
        },
      },
    });
    if (!isIOS) RNCallKeep.setAvailable(true);

    RNCallKeep.addEventListener('endCall', ({ callUUID }) => handlers.onEnd(callUUID));
    RNCallKeep.addEventListener('answerCall', ({ callUUID }) => handlers.onAnswer(callUUID));
    RNCallKeep.addEventListener('didDisplayIncomingCall', ({ callUUID, payload }) =>
      handlers.onIncomingShown(callUUID, (payload ?? {}) as Record<string, unknown>),
    );
    RNCallKeep.addEventListener('didPerformSetMutedCallAction', ({ callUUID, muted }) => {
      if (this.consumeEcho(`mute:${callUUID}`, muted)) return;
      handlers.onMute(callUUID, muted);
    });
    RNCallKeep.addEventListener('didToggleHoldCallAction', ({ callUUID, hold }) => {
      if (this.consumeEcho(`hold:${callUUID}`, hold)) return;
      handlers.onHold(callUUID, hold);
    });
    RNCallKeep.addEventListener('didPerformDTMFAction', ({ callUUID, digits }) => handlers.onDtmf(callUUID, digits));
    RNCallKeep.addEventListener('didChangeAudioRoute', ({ output }) => handlers.onAudioRoute(String(output ?? '')));
    // CallKit owns the audio session; WebRTC may only use it once CallKit activates it.
    RNCallKeep.addEventListener('didActivateAudioSession', () => RTCAudioSession.audioSessionDidActivate());
    RNCallKeep.addEventListener('didDeactivateAudioSession', () => RTCAudioSession.audioSessionDidDeactivate());

    if (isIOS) await this.replayEventsFromBeforeLaunch(handlers);
    this.ready = true;
  }

  /** A VoIP push that launched the app rang (and maybe was answered) before JavaScript listened. */
  private async replayEventsFromBeforeLaunch(handlers: SystemCallHandlers) {
    const events = await RNCallKeep.getInitialEvents().catch(() => []);
    RNCallKeep.clearInitialEvents();
    for (const event of events) {
      const data = event.data as { callUUID?: string; payload?: object } | undefined;
      if (!data?.callUUID) continue;
      if (event.name === 'RNCallKeepDidDisplayIncomingCall')
        handlers.onIncomingShown(data.callUUID, (data.payload ?? {}) as Record<string, unknown>);
      if (event.name === 'RNCallKeepPerformAnswerCallAction') handlers.onAnswer(data.callUUID);
      if (event.name === 'RNCallKeepPerformEndCallAction') handlers.onEnd(data.callUUID);
    }
  }

  private consumeEcho(key: string, value: boolean): boolean {
    if (this.echo.get(key) !== value) return false;
    this.echo.delete(key);
    return true;
  }

  start(uuid: string, label: string) {
    RNCallKeep.startCall(uuid, label, label, 'generic', false);
    RNCallKeep.reportConnectingOutgoingCallWithUUID(uuid);
  }

  showIncoming(uuid: string, caller: string, expiresAt: number) {
    if (!isIOS) KoraRing.showIncomingCall(uuid, caller, expiresAt);
  }

  answered(uuid: string, label: string) {
    if (isIOS) return; // CallKit already has the call.
    KoraRing.dismissIncomingCall(uuid);
    this.start(uuid, label);
  }

  connected(uuid: string, incoming: boolean) {
    if (isIOS) {
      // An answered CallKit call is already connected; only outgoing calls report it.
      if (!incoming) RNCallKeep.reportConnectedOutgoingCallWithUUID(uuid);
      return;
    }
    RNCallKeep.reportConnectedOutgoingCallWithUUID(uuid);
    RNCallKeep.setCurrentCallActive(uuid);
  }

  end(uuid: string, reason: SystemEndReason) {
    if (!isIOS) {
      KoraRing.dismissIncomingCall(uuid);
      KoraRing.releaseLockScreen();
    }
    if (reason === 'local' || reason === 'declined') RNCallKeep.endCall(uuid);
    else RNCallKeep.reportEndCallWithUUID(uuid, END_REASON[reason]);
  }

  setMuted(uuid: string, muted: boolean) {
    this.echo.set(`mute:${uuid}`, muted);
    RNCallKeep.setMutedCall(uuid, muted);
  }

  setOnHold(uuid: string, held: boolean) {
    this.echo.set(`hold:${uuid}`, held);
    RNCallKeep.setOnHold(uuid, held);
  }
}

export const systemCall: SystemCall = new CallKeepSystemCall();
