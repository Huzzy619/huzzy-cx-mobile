import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useState } from 'react';

import { noteDiagnostic } from '@/lib/diagnostics';
import { haptic } from '@/lib/haptics';

/**
 * Dictation for the Ask Kora composer (ASK-MOB-20): the words fill the composer as they are recognised,
 * and the user sends them like typed text. Nothing is sent on its own.
 */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('result', (event) => {
    const text = event.results[0]?.transcript;
    if (text) onText(text);
  });
  useSpeechRecognitionEvent('error', (event) => {
    setListening(false);
    if (event.error === 'not-allowed') setError('Allow the microphone and speech recognition in Settings to dictate.');
    else if (event.error !== 'aborted' && event.error !== 'no-speech') {
      noteDiagnostic(`ask-kora dictation ${event.error}`);
      setError("Couldn't hear that. Try again.");
    }
  });

  const start = async () => {
    setError(null);
    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!permission.granted) {
      setError('Allow the microphone and speech recognition in Settings to dictate.');
      return;
    }
    haptic.selection();
    ExpoSpeechRecognitionModule.start({ interimResults: true, continuous: false });
  };

  const stop = () => ExpoSpeechRecognitionModule.stop();

  return { listening, error, start, stop };
}
