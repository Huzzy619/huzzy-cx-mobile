import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useEffect, useRef, useState } from 'react';

import { noteDiagnostic } from '@/lib/diagnostics';
import { haptic } from '@/lib/haptics';

import { startOwnSpeech, type OwnSpeech } from './voice/ownSpeech';
import { organisationForcesOwnSpeech } from './voice/session';
import { TranscriptBuffer } from './voice/transcriptBuffer';

/** Phone recogniser errors that mean "use our speech service instead". */
const FALLBACK_ERRORS = new Set(['network', 'service-not-allowed', 'language-not-supported']);
const NOT_ALLOWED = 'Allow the microphone and speech recognition in Settings to dictate.';

/**
 * Dictation for the Ask Kora composer (ASK-MOB-20, ASK-VOICE-70, -71): the words fill the composer as
 * they are recognised, after what was already typed, and the user sends them like typed text. The phone's
 * own recogniser first; our speech service when the phone has none, it fails, or the organisation
 * requires ours. Nothing is sent on its own.
 */
export function useDictation(draft: string, setDraft: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const buffer = useRef<TranscriptBuffer | null>(null);
  const own = useRef<OwnSpeech | null>(null);
  const native = useRef(false);

  const onSegment = (segmentId: string, text: string) => {
    buffer.current?.set(segmentId, text);
    if (buffer.current) setDraft(buffer.current.text());
  };

  const startOwn = async () => {
    try {
      own.current = await startOwnSpeech({
        onSegment,
        onEnd: () => {
          own.current = null;
          setListening(false);
        },
      });
      setListening(true);
      haptic.selection();
    } catch {
      noteDiagnostic('ask-kora dictation own speech failed');
      setError("Dictation isn't available right now. You can still type.");
      setListening(false);
    }
  };

  useSpeechRecognitionEvent('start', () => {
    if (native.current) setListening(true);
  });
  useSpeechRecognitionEvent('end', () => {
    if (native.current) {
      native.current = false;
      setListening(false);
    }
  });
  useSpeechRecognitionEvent('result', (event) => {
    const text = event.results[0]?.transcript;
    if (text) onSegment('phone', text);
  });
  useSpeechRecognitionEvent('error', (event) => {
    native.current = false;
    setListening(false);
    if (event.error === 'not-allowed') setError(NOT_ALLOWED);
    else if (FALLBACK_ERRORS.has(event.error)) void startOwn();
    else if (event.error !== 'aborted' && event.error !== 'no-speech') {
      noteDiagnostic(`ask-kora dictation ${event.error}`);
      setError("Couldn't hear that. Try again.");
    }
  });

  const start = async () => {
    setError(null);
    buffer.current = new TranscriptBuffer(draft);
    if ((await organisationForcesOwnSpeech()) || !ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      await startOwn();
      return;
    }
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      setError(NOT_ALLOWED);
      return;
    }
    haptic.selection();
    native.current = true;
    ExpoSpeechRecognitionModule.start({ interimResults: true, continuous: false });
  };

  const stop = () => {
    if (own.current) void own.current.stop();
    else ExpoSpeechRecognitionModule.stop();
  };

  // Leaving the screen ends the microphone.
  useEffect(
    () => () => {
      void own.current?.stop();
    },
    [],
  );

  return { listening, error, start, stop };
}
