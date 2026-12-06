import * as AppIntegrity from '@expo/app-integrity';
import * as Application from 'expo-application';
import { Platform } from 'react-native';

import { api, authSession } from '@/lib/auth';
import { deviceSessionIdOf } from '@/lib/auth/claims';
import { config } from '@/lib/config';
import { prefsStorage } from '@/lib/storage/kv';
import { useSession } from '@/stores/session';

/**
 * Device check (M13, MOB-BE-61, MOB-SEC-45): once per signed-in device session, Apple's App
 * Attest (iPhone) or Google's Play Integrity (Android) vouches that this is the genuine Kora app
 * on a genuine phone. The API stores the result as a signal. It never blocks anything here, and
 * any failure is silent: the phone just sends an empty token so the server records "unavailable".
 */

const CHECKED_KEY = 'integrity.checkedSession';

export type IntegrityDeps = {
  platform: string;
  bundleId: string;
  /** Google Cloud project number for Play Integrity (Android). Empty skips the check. */
  cloudProjectNumber: string;
  challenge: () => Promise<string>;
  send: (body: { bundle_id: string; token: string; key_id: string }) => Promise<unknown>;
  appAttest: {
    supported: boolean;
    generateKey: () => Promise<string>;
    attest: (key: string, c: string) => Promise<string>;
  };
  playIntegrity: { prepare: (project: string) => Promise<void>; request: (hash: string) => Promise<string> };
};

/** What the phone sends back for a challenge. An empty token means "can't attest here". */
export async function attestationFor(
  challenge: string,
  deps: Pick<IntegrityDeps, 'platform' | 'cloudProjectNumber' | 'appAttest' | 'playIntegrity'>,
): Promise<{ token: string; key_id: string }> {
  try {
    if (deps.platform === 'ios' && deps.appAttest.supported) {
      // A fresh key each time: Apple attests a key only once.
      const keyId = await deps.appAttest.generateKey();
      return { token: await deps.appAttest.attest(keyId, challenge), key_id: keyId };
    }
    if (deps.platform === 'android' && deps.cloudProjectNumber) {
      await deps.playIntegrity.prepare(deps.cloudProjectNumber);
      return { token: await deps.playIntegrity.request(challenge), key_id: '' };
    }
  } catch {
    // Simulator, no Play services, Apple or Google unreachable: report "can't attest".
  }
  return { token: '', key_id: '' };
}

/** Run the check if this device session hasn't been checked yet. */
export async function checkDeviceIntegrity(deps: IntegrityDeps = defaultDeps()): Promise<boolean> {
  const sessionId = deviceSessionIdOf(authSession.accessToken);
  if (!sessionId || prefsStorage.getString(CHECKED_KEY) === sessionId) return false;
  const challenge = await deps.challenge();
  const { token, key_id } = await attestationFor(challenge, deps);
  await deps.send({ bundle_id: deps.bundleId, token, key_id });
  prefsStorage.set(CHECKED_KEY, sessionId);
  return true;
}

function defaultDeps(): IntegrityDeps {
  return {
    platform: Platform.OS,
    bundleId: Application.applicationId ?? '',
    cloudProjectNumber: config.playCloudProjectNumber,
    challenge: async () => {
      const { data, error } = await api.POST('/api/v1/auth/attestation/challenge');
      if (error || !data) throw new Error('No challenge');
      return data.challenge;
    },
    send: async (body) => {
      const { error } = await api.POST('/api/v1/auth/attestation', { body });
      if (error) throw new Error('Not recorded');
    },
    appAttest: {
      supported: Platform.OS === 'ios' && AppIntegrity.isSupported,
      generateKey: AppIntegrity.generateKeyAsync,
      attest: AppIntegrity.attestKeyAsync,
    },
    playIntegrity: {
      prepare: AppIntegrity.prepareIntegrityTokenProviderAsync,
      request: AppIntegrity.requestIntegrityCheckAsync,
    },
  };
}

let installed = false;

/** Mount once from the root layout: checks after each sign-in. */
export function installDeviceIntegrity() {
  if (installed) return;
  installed = true;
  useSession.subscribe((s, prev) => {
    if (s.status === 'signedIn' && !s.preview && prev.status !== 'signedIn') {
      void checkDeviceIntegrity().catch(() => undefined);
    }
  });
}
