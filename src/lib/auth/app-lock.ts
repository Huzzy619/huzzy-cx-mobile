import * as LocalAuthentication from 'expo-local-authentication';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { setLockOnBoot } from '@/lib/auth';
import { usePreferences } from '@/stores/preferences';
import { useSession } from '@/stores/session';

/**
 * App lock (MOB-SEC-22, MOB-SCR-04): a local gate on cold start and after the background timeout.
 * It never replaces MFA. An active call is exempt so returning to a call never asks for Face ID (M07).
 */
let exempt = false;
export function setLockExempt(value: boolean) {
  exempt = value;
}

/** Pure decision, unit-tested: lock when backgrounded for at least the chosen minutes. */
export function shouldLock(backgroundedAt: number | null, now: number, lockAfterMinutes: number | null): boolean {
  if (lockAfterMinutes === null || backgroundedAt === null) return false;
  return now - backgroundedAt >= lockAfterMinutes * 60_000;
}

setLockOnBoot(() => usePreferences.getState().lockAfterMinutes !== null && !exempt);

/** Mount once inside the signed-in shell. */
export function useAppLock() {
  useEffect(() => {
    let backgroundedAt: number | null = null;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') backgroundedAt = Date.now();
      if (state === 'active') {
        const { status, preview } = useSession.getState();
        const lockAfter = usePreferences.getState().lockAfterMinutes;
        if (status === 'signedIn' && !preview && !exempt && shouldLock(backgroundedAt, Date.now(), lockAfter)) {
          useSession.setState({ locked: true });
        }
        backgroundedAt = null;
      }
    });
    return () => sub.remove();
  }, []);
}

/** Biometrics with device-passcode fallback. A phone with no screen lock at all can't be gated: unlock. */
export async function unlock(): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) {
    useSession.setState({ locked: false });
    return true;
  }
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Unlock Kora',
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
  });
  if (result.success) useSession.setState({ locked: false });
  return result.success;
}
