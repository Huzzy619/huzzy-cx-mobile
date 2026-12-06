import { prefsStorage } from '@/lib/storage/kv';

import { attestationFor, checkDeviceIntegrity, type IntegrityDeps } from '../integrity';

const mockSession = { accessToken: null as string | null };
jest.mock('@/lib/auth', () => ({
  api: {},
  // A getter: the mock is built before `mockSession` exists.
  get authSession() {
    return mockSession;
  },
}));
jest.mock('@expo/app-integrity', () => ({ isSupported: false }));
jest.mock('expo-application', () => ({ applicationId: 'cx.kora.app' }));

/** An access token whose only claim that matters here is the device session (`dvc`). */
function tokenFor(deviceSession: string) {
  const payload = btoa(JSON.stringify({ dvc: deviceSession })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

function deps(over: Partial<IntegrityDeps> = {}): IntegrityDeps {
  return {
    platform: 'ios',
    bundleId: 'cx.kora.app',
    cloudProjectNumber: '',
    challenge: jest.fn(async () => 'challenge-1'),
    send: jest.fn(async () => undefined),
    appAttest: {
      supported: true,
      generateKey: jest.fn(async () => 'key-1'),
      attest: jest.fn(async () => 'attestation-b64'),
    },
    playIntegrity: { prepare: jest.fn(async () => undefined), request: jest.fn(async () => 'play-token') },
    ...over,
  };
}

beforeEach(() => prefsStorage.clearAll());

describe('attestationFor', () => {
  it('uses App Attest with a fresh key on iPhone', async () => {
    const d = deps();
    expect(await attestationFor('c', d)).toEqual({ token: 'attestation-b64', key_id: 'key-1' });
    expect(d.appAttest.attest).toHaveBeenCalledWith('key-1', 'c');
  });

  it('uses Play Integrity with the challenge as the request hash on Android', async () => {
    const d = deps({ platform: 'android', cloudProjectNumber: '123' });
    expect(await attestationFor('c', d)).toEqual({ token: 'play-token', key_id: '' });
    expect(d.playIntegrity.prepare).toHaveBeenCalledWith('123');
    expect(d.playIntegrity.request).toHaveBeenCalledWith('c');
  });

  it('sends an empty token when the phone cannot attest', async () => {
    const unsupported = deps({ appAttest: { ...deps().appAttest, supported: false } });
    expect(await attestationFor('c', unsupported)).toEqual({ token: '', key_id: '' });
    const failing = deps({
      appAttest: { ...deps().appAttest, attest: jest.fn(async () => Promise.reject(new Error('no network'))) },
    });
    expect(await attestationFor('c', failing)).toEqual({ token: '', key_id: '' });
    expect(await attestationFor('c', deps({ platform: 'android' }))).toEqual({ token: '', key_id: '' });
  });
});

describe('checkDeviceIntegrity', () => {
  it('checks once per device session', async () => {
    mockSession.accessToken = tokenFor('device-1');
    const d = deps();
    expect(await checkDeviceIntegrity(d)).toBe(true);
    expect(d.send).toHaveBeenCalledWith({ bundle_id: 'cx.kora.app', token: 'attestation-b64', key_id: 'key-1' });
    expect(await checkDeviceIntegrity(d)).toBe(false);

    mockSession.accessToken = tokenFor('device-2');
    expect(await checkDeviceIntegrity(d)).toBe(true);
    expect(d.send).toHaveBeenCalledTimes(2);
  });

  it('tries again next time when sending failed', async () => {
    mockSession.accessToken = tokenFor('device-3');
    const d = deps({ send: jest.fn(async () => Promise.reject(new Error('offline'))) });
    await expect(checkDeviceIntegrity(d)).rejects.toThrow('offline');
    const retry = deps();
    expect(await checkDeviceIntegrity(retry)).toBe(true);
  });

  it('does nothing without a signed-in phone session', async () => {
    mockSession.accessToken = null;
    const d = deps();
    expect(await checkDeviceIntegrity(d)).toBe(false);
    expect(d.challenge).not.toHaveBeenCalled();
  });
});
