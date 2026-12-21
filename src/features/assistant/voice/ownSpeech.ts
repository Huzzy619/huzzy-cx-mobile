import { Room, RoomEvent } from 'livekit-client';

import { endVoiceSession, startVoiceSession } from './session';

const TRANSCRIPT_TOPIC = 'lk.transcription';

export type OwnSpeech = { stop: () => Promise<void> };

/**
 * Dictation through our speech service (ASK-VOICE-71): a LiveKit room with the worker in `dictation`
 * mode, which sends back `lk.transcription` text streams. Used when the phone's recogniser is
 * unavailable or fails, or the organisation requires ours. Nothing is recorded or kept.
 */
export async function startOwnSpeech(handlers: {
  onSegment: (segmentId: string, text: string) => void;
  onEnd: () => void;
}): Promise<OwnSpeech> {
  const session = await startVoiceSession('dictation');
  const roomName = session.room;
  const room = new Room({ audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true } });
  room.registerTextStreamHandler(TRANSCRIPT_TOPIC, async (reader) => {
    const segment = reader.info.attributes?.['lk.segment_id'] ?? reader.info.id;
    let text = '';
    try {
      for await (const chunk of reader) text += chunk;
    } catch {
      return; // a stream that breaks partway costs one phrase, not the dictation
    }
    if (text.trim()) handlers.onSegment(segment, text.trim());
  });
  room.on(RoomEvent.Disconnected, handlers.onEnd);
  await room.connect(session.url, session.token);
  await room.localParticipant.setMicrophoneEnabled(true);
  return {
    stop: async () => {
      await room.disconnect();
      await endVoiceSession(roomName).catch(() => undefined);
    },
  };
}
