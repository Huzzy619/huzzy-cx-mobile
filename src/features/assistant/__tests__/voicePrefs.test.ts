const mockGet = jest.fn();
const mockPatch = jest.fn();
const mockPost = jest.fn();

jest.mock('@/api', () => ({
  api: {
    GET: (...a: unknown[]) => mockGet(...a),
    PATCH: (...a: unknown[]) => mockPatch(...a),
    POST: (...a: unknown[]) => mockPost(...a),
  },
  unwrap: (result: unknown) => result,
  ApiError: class ApiError extends Error {},
}));
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn() }));
jest.mock('@/lib/auth', () => ({ authSession: { accessToken: 'token' } }));
jest.mock('@/lib/config', () => ({ config: { apiBaseUrl: 'http://api.test' } }));
jest.mock('@/lib/device/client-header', () => ({ clientHeaderValue: () => 'kora-test' }));
jest.mock('@/stores/session', () => ({ useSession: { getState: () => ({ principal: { organisationId: 'org-1' } }) } }));

import { useVoicePrefs } from '../voice/prefs';
import { forgetAssistantSession, startAssistantSession } from '../voice/session';

const SEEN = { voice_id: 'jacqueline', captions_on: true, welcome_seen: true };

beforeEach(() => {
  jest.clearAllMocks();
  forgetAssistantSession();
  useVoicePrefs.setState({ loaded: false, voiceId: '', captionsOn: true, welcomeSeen: false });
});

describe('Ask Kora voice preferences (AK22)', () => {
  it('loads what the server saved for this person', async () => {
    mockGet.mockResolvedValue({ voice_id: 'arlo', captions_on: false, welcome_seen: true });
    await useVoicePrefs.getState().load();
    expect(useVoicePrefs.getState()).toMatchObject({
      loaded: true,
      voiceId: 'arlo',
      captionsOn: false,
      welcomeSeen: true,
    });
  });

  it('shows a change at once and keeps the server answer', async () => {
    mockPatch.mockImplementation(async () => {
      // While the save is out, the screen already shows the new value.
      expect(useVoicePrefs.getState().captionsOn).toBe(false);
      return { ...SEEN, captions_on: false };
    });
    await useVoicePrefs.getState().save({ captionsOn: false });
    expect(mockPatch.mock.calls[0][1].body).toEqual({
      voice_id: undefined,
      captions_on: false,
      welcome_seen: undefined,
    });
    expect(useVoicePrefs.getState().captionsOn).toBe(false);
  });

  it('can bring the welcome back', async () => {
    mockPatch.mockResolvedValue({ ...SEEN, welcome_seen: false });
    await useVoicePrefs.getState().save({ welcomeSeen: false });
    expect(useVoicePrefs.getState().welcomeSeen).toBe(false);
  });
});

describe('starting voice mode twice in a moment (AK22)', () => {
  const session = { url: 'ws://x', token: 't', room: 'assistant-1', expires_at: 'soon' };

  it('opens one room, not two', async () => {
    mockPost.mockResolvedValue(session);
    const [first, second] = await Promise.all([startAssistantSession('thread-1'), startAssistantSession('thread-1')]);
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);
  });

  it('starts a fresh one after the last ended, or after a failure', async () => {
    mockPost.mockResolvedValue(session);
    await startAssistantSession();
    forgetAssistantSession();
    await startAssistantSession();
    expect(mockPost).toHaveBeenCalledTimes(2);

    mockPost.mockRejectedValueOnce(new Error('down'));
    forgetAssistantSession();
    await expect(startAssistantSession()).rejects.toThrow('down');
    await startAssistantSession();
    expect(mockPost).toHaveBeenCalledTimes(4);
  });
});
