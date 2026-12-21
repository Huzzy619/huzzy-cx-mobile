import { api, unwrap } from '@/api';

/**
 * Whether the organisation lets Kora see pictures (`allow_sharing`, ASK-VOICE-68). When it can't be read the
 * answer is no. The server enforces the same rule; this only keeps the buttons honest.
 */
export async function sharingAllowed(): Promise<boolean> {
  try {
    const settings = unwrap(await api.GET('/api/v1/{organisation_id}/assistant/settings', {}));
    return settings.allow_sharing === true;
  } catch {
    return false;
  }
}
