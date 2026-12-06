import { create } from 'zustand';

import type { AuthTokens } from './api';

/** The in-progress MFA challenge between the login and MFA screens. Memory only, never persisted. */
export type Challenge = {
  tempToken: string;
  methods: string[];
  defaultMethod: string | null;
  maskedEmail: string | null;
  maskedPhone: string | null;
};

export const useAuthFlow = create<{ challenge: Challenge | null; setChallenge: (c: Challenge | null) => void }>(
  (set) => ({
    challenge: null,
    setChallenge: (challenge) => set({ challenge }),
  }),
);

export function challengeFrom(tokens: AuthTokens): Challenge | null {
  if (!tokens.mfa_required || !tokens.temp_token) return null;
  return {
    tempToken: tokens.temp_token,
    methods: tokens.methods ?? [],
    defaultMethod: tokens.default_method ?? null,
    maskedEmail: tokens.masked_email ?? null,
    maskedPhone: tokens.masked_phone ?? null,
  };
}

/** Code methods the phone can complete; passkeys wait for the M02 spike (MOB-SEC-21). */
export const PHONE_METHODS = ['totp', 'email', 'sms'] as const;

export function usableMethods(challenge: Challenge): string[] {
  return challenge.methods.filter((m) => (PHONE_METHODS as readonly string[]).includes(m));
}

export function methodLabel(method: string, challenge?: Challenge | null): string {
  switch (method) {
    case 'totp':
      return 'Authenticator app';
    case 'email':
      return challenge?.maskedEmail ? `Email to ${challenge.maskedEmail}` : 'Email code';
    case 'sms':
      return challenge?.maskedPhone ? `Text to ${challenge.maskedPhone}` : 'Text message code';
    case 'passkey':
      return 'Passkey';
    default:
      return method;
  }
}
