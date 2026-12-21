import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
export type VoiceSession = components['schemas']['VoiceSessionOut'];

/** A room for Ask Kora voice mode or dictation, and a token to join it (ASK-VOICE-20). */
export async function startVoiceSession(
  mode: 'assistant' | 'dictation',
  language?: string,
  threadId?: string,
): Promise<VoiceSession> {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/assistant/voice/sessions', {
      body: { mode, language: language ?? null, thread_id: threadId ?? null },
    }),
  );
}

/**
 * Starting voice mode twice in a moment (an effect that runs twice, or a double tap) must not open two
 * rooms: the server ends the older one, but if both requests land together each gets a worker and the
 * app can join the wrong room, where nobody answers. A start within a few seconds of another shares it.
 */
const SHARE_START_MS = 10_000;
let recent: { at: number; session: Promise<VoiceSession> } | null = null;

export function startAssistantSession(threadId?: string): Promise<VoiceSession> {
  if (recent && Date.now() - recent.at < SHARE_START_MS) return recent.session;
  const session = startVoiceSession('assistant', undefined, threadId);
  recent = { at: Date.now(), session };
  session.catch(() => {
    if (recent?.session === session) recent = null;
  });
  return session;
}

/** The session ended: the next start is a new one. */
export function forgetAssistantSession() {
  recent = null;
}

/** Whether the organisation makes dictation use our speech service instead of the phone's. */
export async function organisationForcesOwnSpeech(): Promise<boolean> {
  try {
    const settings = unwrap(await api.GET('/api/v1/{organisation_id}/assistant/settings', {}));
    return Boolean(settings.force_own_speech);
  } catch {
    return false;
  }
}

/** Tell the server a session is over so it charges for it (ASK-VOICE-81). */
export async function endVoiceSession(room: string): Promise<void> {
  unwrap(
    await api.POST('/api/v1/{organisation_id}/assistant/voice/sessions/{room}/end', {
      params: { path: { room } },
    }),
  );
}
