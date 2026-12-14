import * as LocalAuthentication from 'expo-local-authentication';

import { decide, issueStepUp, type DecideResult, type StepUpMethod, type StepUpScope, type Verb } from './api';

/**
 * Deciding on the phone (M10, MOB-SEC-23):
 *
 *   Approve → Face ID / fingerprint (or the device passcode) → step-up token → decision.
 *   Reject  → the phone is unlocked and in the app → reject-only token → decision.
 *
 * The server refuses a phone decision without the token. If the token is refused as expired
 * (slow network, app backgrounded), the person confirms once more and it's tried again.
 */

export type ScreenLock = 'none' | 'passcode' | 'biometric';
export type Auth = 'ok' | 'cancelled' | 'failed';

export type StepUpDeps = {
  screenLock: () => Promise<ScreenLock>;
  authenticate: (prompt: string) => Promise<Auth>;
  issue: (method: StepUpMethod, scope: StepUpScope) => Promise<string>;
  decide: (token: string) => Promise<DecideResult>;
};

export type Outcome =
  { ok: true } | { ok: false; reason: 'no-screen-lock' | 'cancelled' | 'failed' | 'refused'; message: string };

const NO_LOCK = 'Set a screen lock on this phone to approve here, or approve on the web.';

/** Approve: always a biometric or passcode prompt first. */
export async function approveFlow(deps: StepUpDeps, prompt: string): Promise<Outcome> {
  const lock = await deps.screenLock();
  if (lock === 'none') return { ok: false, reason: 'no-screen-lock', message: NO_LOCK };
  const method: StepUpMethod = lock === 'biometric' ? 'biometric' : 'device_passcode';

  for (let attempt = 0; attempt < 2; attempt++) {
    const auth = await deps.authenticate(prompt);
    if (auth === 'cancelled') return { ok: false, reason: 'cancelled', message: 'Not approved.' };
    if (auth === 'failed') return { ok: false, reason: 'failed', message: 'We couldn’t confirm it’s you.' };
    const result = await spend(deps, method, 'approval.decide');
    if (result.ok || !result.stepUpRequired) return outcome(result);
    // The token expired before it was used: confirm once more.
  }
  return { ok: false, reason: 'refused', message: 'That took too long. Try again.' };
}

/** Reject: the open, unlocked app is the proof (a reject can never move money). */
export async function rejectFlow(deps: StepUpDeps): Promise<Outcome> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await spend(deps, 'device_unlock', 'approval.reject');
    if (result.ok || !result.stepUpRequired) return outcome(result);
  }
  return { ok: false, reason: 'refused', message: 'Couldn’t reject it. Try again.' };
}

async function spend(deps: StepUpDeps, method: StepUpMethod, scope: StepUpScope): Promise<DecideResult> {
  try {
    return await deps.decide(await deps.issue(method, scope));
  } catch (error) {
    return { ok: false, stepUpRequired: false, message: error instanceof Error ? error.message : 'Network error.' };
  }
}

function outcome(result: DecideResult): Outcome {
  return result.ok ? { ok: true } : { ok: false, reason: 'refused', message: result.message };
}

// --- The real phone --------------------------------------------------------------------

async function screenLock(): Promise<ScreenLock> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) return 'none';
  return level === LocalAuthentication.SecurityLevel.SECRET ? 'passcode' : 'biometric';
}

async function authenticate(prompt: string): Promise<Auth> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: prompt,
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
  });
  if (result.success) return 'ok';
  return result.error === 'user_cancel' || result.error === 'system_cancel' || result.error === 'app_cancel'
    ? 'cancelled'
    : 'failed';
}

function phone(id: string, verb: Verb, body: { reason?: string }): StepUpDeps {
  return { screenLock, authenticate, issue: issueStepUp, decide: (token) => decide(id, verb, token, body) };
}

/**
 * Confirm it's you with Face ID, fingerprint or the passcode, then spend the step-up token on
 * something other than an approval (Ask Kora plans with a high-risk step, AK08).
 */
export function confirmOnPhone(prompt: string, use: (token: string) => Promise<DecideResult>): Promise<Outcome> {
  return approveFlow({ screenLock, authenticate, issue: issueStepUp, decide: use }, prompt);
}

export function approveOnPhone(id: string, prompt: string): Promise<Outcome> {
  return approveFlow(phone(id, 'approve', {}), prompt);
}

export function rejectOnPhone(id: string, reason: string): Promise<Outcome> {
  return rejectFlow(phone(id, 'reject', { reason }));
}
