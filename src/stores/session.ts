import { create } from 'zustand';

import { personaForRole } from '@/core/roles';
import type { Persona } from '@/core/persona';
import type { UpgradeInfo } from '@/api/client';

export type Principal = {
  userId: string;
  name: string;
  email: string;
  /** Membership role in the active organisation (owner, admin, supervisor, qa, agent, finance, …). */
  role: string | null;
  organisationId: string;
  organisationName: string;
  permissions: string[];
  mfaEnabled: boolean;
  emailVerified: boolean;
};

/**
 * Lifecycle (architecture/overview.md §4): booting → signedOut | signedIn. `locked` overlays signedIn
 * (app lock), `offline` marks a session restored from cache without reaching the server.
 * `preview` is a dev-only mocked principal (no tokens) for shell work without an API.
 */
export type SessionStatus = 'booting' | 'signedOut' | 'signedIn';

type SessionState = {
  status: SessionStatus;
  principal: Principal | null;
  locked: boolean;
  offline: boolean;
  preview: boolean;
  upgrade: UpgradeInfo | null;
  /** Shown once on the sign-in screen after the server ended the session. */
  signedOutReason: 'revoked' | null;
};

export const useSession = create<SessionState>()(() => ({
  status: 'booting',
  principal: null,
  locked: false,
  offline: false,
  preview: false,
  upgrade: null,
  signedOutReason: null,
}));

export function usePersona(): Persona {
  return useSession((s) => personaForRole(s.principal?.role));
}

export const PREVIEW_PRINCIPAL: Omit<Principal, 'role'> = {
  userId: 'preview-user',
  name: 'Ada Obi',
  email: 'ada@example.test',
  organisationId: 'preview-org',
  organisationName: 'Kora Demo',
  permissions: [],
  mfaEnabled: false,
  emailVerified: true,
};
