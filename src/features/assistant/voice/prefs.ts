import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { create } from 'zustand';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
import { authSession } from '@/lib/auth';
import { config } from '@/lib/config';
import { clientHeaderValue } from '@/lib/device/client-header';
import { useSession } from '@/stores/session';

export type VoiceChoice = components['schemas']['VoiceChoiceOut'];
export type Greeting = components['schemas']['VoiceGreetingOut'];
type Settings = components['schemas']['VoiceUserSettingsOut'];

/**
 * One person's voice choices (AK22): which voice, whether captions show, and whether the first-time
 * welcome has been seen. Saved on the server for them only; this store is the copy the screens read.
 */
type Prefs = {
  loaded: boolean;
  voiceId: string;
  captionsOn: boolean;
  welcomeSeen: boolean;
  load: () => Promise<void>;
  save: (patch: { voiceId?: string; captionsOn?: boolean; welcomeSeen?: boolean }) => Promise<void>;
};

const fromServer = (s: Settings) => ({
  loaded: true,
  voiceId: s.voice_id,
  captionsOn: s.captions_on,
  welcomeSeen: s.welcome_seen,
});

const SETTINGS = '/api/v1/{organisation_id}/assistant/voice/settings' as const;

export const useVoicePrefs = create<Prefs>((set) => ({
  loaded: false,
  voiceId: '',
  captionsOn: true,
  welcomeSeen: false,
  load: async () => set(fromServer(unwrap(await api.GET(SETTINGS, {})))),
  save: async ({ voiceId, captionsOn, welcomeSeen }) => {
    // Show the change at once; the server's answer is the one that stays.
    set({
      ...(voiceId !== undefined && { voiceId }),
      ...(captionsOn !== undefined && { captionsOn }),
      ...(welcomeSeen !== undefined && { welcomeSeen }),
    });
    set(
      fromServer(
        unwrap(
          await api.PATCH(SETTINGS, {
            body: { voice_id: voiceId, captions_on: captionsOn, welcome_seen: welcomeSeen },
          }),
        ),
      ),
    );
  },
}));

export async function listVoices(): Promise<VoiceChoice[]> {
  return unwrap(await api.GET('/api/v1/{organisation_id}/assistant/voice/voices', {}));
}

export async function fetchGreeting(threadId?: string): Promise<Greeting> {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/assistant/voice/greeting', {
      body: { thread_id: threadId ?? null },
    }),
  );
}

let current: AudioPlayer | null = null;

export function stopClip() {
  current?.remove();
  current = null;
}

/** Plays one stored clip (a voice sample or a welcome line). Starting another stops the last. */
export function playClip(path: string): void {
  const org = useSession.getState().principal?.organisationId;
  const token = authSession.accessToken;
  if (!org || !token) return;
  stopClip();
  try {
    const player = createAudioPlayer({
      uri: `${config.apiBaseUrl}/api/v1/${org}${path}`,
      headers: { Authorization: `Bearer ${token}`, 'X-Kora-Client': clientHeaderValue() },
    });
    current = player;
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish && current === player) stopClip();
    });
    player.play();
  } catch {
    // A sound that cannot play is skipped, never an error.
  }
}
