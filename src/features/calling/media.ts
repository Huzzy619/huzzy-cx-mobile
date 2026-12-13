import { AndroidAudioTypePresets, AudioSession } from '@livekit/react-native';
import {
  ConnectionQuality,
  DisconnectReason,
  ParticipantKind,
  type RemoteParticipant,
  type RemoteTrack,
  Room,
  RoomEvent,
  Track,
} from 'livekit-client';
import { Platform } from 'react-native';

import { callAudioPublishing, isDataSaverOn } from '@/lib/data-saver';

import { speakerOf, type TranscriptLine } from './transcript';

/**
 * The LiveKit leg (calling.md §2.3): the phone joins the caller's room as `softphone-{agent}`,
 * publishes the mic (Opus, DTX, never video) and plays the customer. Tokens stay in memory.
 */
export type MediaHandlers = {
  onConnected: () => void;
  onReconnecting: () => void;
  onReconnected: () => void;
  /** The room is gone: the customer hung up, the server ended it, or we gave up. */
  onDisconnected: (reason: 'remote' | 'network' | 'local' | 'replaced') => void;
  onQuality: (quality: 'excellent' | 'good' | 'poor' | 'lost' | 'unknown') => void;
  /** A live transcript segment (M09): interim or final text from one speaker. */
  onTranscript?: (line: TranscriptLine) => void;
};

export type ConnectOptions = {
  /** False for a supervisor's Monitor: the mic is never opened, so no mic indicator (M09). */
  publishMic?: boolean;
};

const TRANSCRIPT_TOPIC = 'lk.transcription';

const QUALITY: Record<string, 'excellent' | 'good' | 'poor' | 'lost' | 'unknown'> = {
  [ConnectionQuality.Excellent]: 'excellent',
  [ConnectionQuality.Good]: 'good',
  [ConnectionQuality.Poor]: 'poor',
  [ConnectionQuality.Lost]: 'lost',
};

/** LiveKit's reason → what it means for the call. Exported for tests. */
export function disconnectMeaning(reason: DisconnectReason | undefined): 'remote' | 'network' | 'local' | 'replaced' {
  switch (reason) {
    case DisconnectReason.CLIENT_INITIATED:
      return 'local';
    case DisconnectReason.DUPLICATE_IDENTITY:
      return 'replaced';
    case DisconnectReason.ROOM_DELETED:
    case DisconnectReason.PARTICIPANT_REMOVED:
    case DisconnectReason.ROOM_CLOSED:
      return 'remote';
    default:
      return 'network';
  }
}

export function isCustomer(participant: Pick<RemoteParticipant, 'kind'>): boolean {
  return participant.kind === ParticipantKind.SIP;
}

export class CallMedia {
  private room: Room | null = null;
  private remoteVolume = 1;

  async configureAudio() {
    await AudioSession.configureAudio({
      android: {
        preferredOutputList: ['bluetooth', 'headset', 'earpiece', 'speaker'],
        audioTypeOptions: AndroidAudioTypePresets.communication,
      },
      // A call starts on the earpiece; the proximity sensor turns the screen off (MOB-CALL-28).
      ios: { defaultOutput: 'earpiece' },
    });
    await AudioSession.startAudioSession();
  }

  async connect(url: string, token: string, handlers: MediaHandlers, { publishMic = true }: ConnectOptions = {}) {
    await this.disconnect();
    const room = new Room({
      adaptiveStream: false,
      dynacast: false,
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      publishDefaults: callAudioPublishing(isDataSaverOn()),
    });
    this.room = room;
    room
      .on(RoomEvent.Reconnecting, handlers.onReconnecting)
      .on(RoomEvent.SignalReconnecting, handlers.onReconnecting)
      .on(RoomEvent.Reconnected, handlers.onReconnected)
      .on(RoomEvent.Disconnected, (reason?: DisconnectReason) => {
        if (this.room === room) this.room = null;
        handlers.onDisconnected(disconnectMeaning(reason));
      })
      .on(RoomEvent.ParticipantDisconnected, (participant: RemoteParticipant) => {
        // The customer's SIP leg left: the call is over for us too.
        if (isCustomer(participant)) handlers.onDisconnected('remote');
      })
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind === Track.Kind.Audio) this.applyVolume(track);
      })
      .on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
        if (participant.isLocal) handlers.onQuality(QUALITY[quality] ?? 'unknown');
      });
    this.listenForTranscript(room, handlers.onTranscript);
    await room.connect(url, token, { autoSubscribe: true });
    // Left (hung up) while we were connecting: close this room without opening its mic.
    if (this.room !== room) return room.disconnect();
    if (publishMic) await room.localParticipant.setMicrophoneEnabled(true);
    if (this.room !== room) return room.disconnect();
    handlers.onConnected();
  }

  private listenForTranscript(room: Room, onTranscript: MediaHandlers['onTranscript']) {
    if (!onTranscript) return;
    room.registerTextStreamHandler(TRANSCRIPT_TOPIC, async (reader, sender) => {
      const attributes = reader.info.attributes ?? {};
      const participant = room.remoteParticipants.get(sender.identity);
      const kind =
        participant?.kind === ParticipantKind.SIP
          ? 'sip'
          : participant?.kind === ParticipantKind.AGENT
            ? 'agent'
            : 'standard';
      const line = {
        id: attributes['lk.segment_id'] ?? reader.info.id,
        speaker: speakerOf(sender.identity, kind),
      };
      // Text arrives in chunks while it's spoken; show it as it grows.
      let text = '';
      try {
        for await (const chunk of reader) {
          text += chunk;
          if (text.trim()) onTranscript({ ...line, text: text.trim(), final: false });
        }
      } catch {
        return; // the sender stopped mid-stream; the next segment carries on
      }
      if (!text.trim()) return;
      onTranscript({ ...line, text: text.trim(), final: attributes['lk.transcription_final'] !== 'false' });
    });
  }

  async setMic(enabled: boolean) {
    await this.room?.localParticipant.setMicrophoneEnabled(enabled);
  }

  /** While held, the agent doesn't hear the customer (who hears hold music). */
  setRemoteAudible(audible: boolean) {
    this.remoteVolume = audible ? 1 : 0;
    this.room?.remoteParticipants.forEach((participant) =>
      participant.audioTrackPublications.forEach((pub) => pub.track && this.applyVolume(pub.track)),
    );
  }

  private applyVolume(track: RemoteTrack) {
    try {
      (track as unknown as { setVolume?: (v: number) => void }).setVolume?.(this.remoteVolume);
    } catch {
      // A track that is already gone has no volume to set.
    }
  }

  async sendDtmf(code: number, digit: string) {
    await this.room?.localParticipant.publishDtmf(code, digit);
  }

  async setSpeaker(on: boolean) {
    if (Platform.OS === 'ios') await AudioSession.selectAudioOutput(on ? 'force_speaker' : 'default');
    else await AudioSession.selectAudioOutput(on ? 'speaker' : 'earpiece');
  }

  async showRoutePicker() {
    await AudioSession.showAudioRoutePicker();
  }

  async disconnect() {
    const room = this.room;
    this.room = null;
    if (room) await room.disconnect();
  }

  async stopAudio() {
    await AudioSession.stopAudioSession();
  }
}
