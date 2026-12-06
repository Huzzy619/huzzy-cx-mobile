import { createApiClient, unwrap } from '@/api/client';
import { AuthSession, type TokenPair } from '@/lib/auth/auth-session';
import { config } from '@/lib/config';
import { clientHeaderValue } from '@/lib/device/client-header';
import { deviceId, deviceName } from '@/lib/device/identity';
import { encryptedStorage, wipeEncryptedStorage } from '@/lib/storage/encrypted';
import { secureStorage } from '@/lib/storage/secure';
import { PREVIEW_PRINCIPAL, useSession, type Principal } from '@/stores/session';

/**
 * App-level auth wiring: one AuthSession, one API client, and the boot / sign-in / sign-out steps that
 * move the session store through its states (MOB-ARCH-30, MOB-SEC-06/08).
 */
let installId = '';
/** Tenant for `/api/v1/{organisation_id}/…` routes: the signed-in organisation. */
let activeOrganisationId: string | null = null;

async function deviceHeaders(): Promise<Record<string, string>> {
  if (!installId) installId = await deviceId();
  return { 'X-Kora-Client': clientHeaderValue(), 'X-Kora-Device-Id': installId, 'X-Kora-Device-Name': deviceName() };
}

export const authSession = new AuthSession({
  baseUrl: config.apiBaseUrl,
  storage: secureStorage,
  getDeviceId: () => deviceId(),
  baseHeaders: deviceHeaders,
  onSignedOut: () => {
    void wipeLocal('revoked');
  },
});

export const api = createApiClient({
  baseUrl: config.apiBaseUrl,
  clientHeader: clientHeaderValue(),
  extraHeaders: (): Record<string, string> =>
    installId ? { 'X-Kora-Device-Id': installId, 'X-Kora-Device-Name': deviceName() } : {},
  getAccessToken: () => authSession.accessToken,
  getOrganisationId: () => activeOrganisationId ?? useSession.getState().principal?.organisationId ?? null,
  refresh: async () => (await authSession.refresh()) === 'ok',
  onUpgradeRequired: (upgrade) => useSession.setState({ upgrade }),
});

const PRINCIPAL_KEY = 'principal';

async function cachePrincipal(principal: Principal | null) {
  const store = await encryptedStorage();
  if (principal) store.set(PRINCIPAL_KEY, JSON.stringify(principal));
  else store.remove(PRINCIPAL_KEY);
}

async function cachedPrincipal(): Promise<Principal | null> {
  const raw = (await encryptedStorage()).getString(PRINCIPAL_KEY);
  try {
    return raw ? (JSON.parse(raw) as Principal) : null;
  } catch {
    return null;
  }
}

/** /auth/me + the organisation's name → the app's Principal. */
export async function loadPrincipal(): Promise<Principal> {
  const me = unwrap(await api.GET('/api/v1/auth/me'));
  activeOrganisationId = me.organisation_id;
  let organisationName = '';
  try {
    const org = unwrap(await api.GET('/api/v1/{organisation_id}/organisations/me'));
    organisationName = org.name;
  } catch {
    // The name is cosmetic; a role without organisation read access still signs in.
  }
  return {
    userId: me.user_id ?? '',
    name: me.full_name || me.email || '',
    email: me.email ?? '',
    role: me.role,
    organisationId: me.organisation_id,
    organisationName,
    permissions: me.permissions,
    mfaEnabled: me.mfa_enabled,
    emailVerified: me.email_verified,
  };
}

/** Cold start: refresh before any API call (MOB-SEC-06); fall back to the cached principal offline. */
export async function boot(): Promise<void> {
  installId = await deviceId();
  if (!(await authSession.hasRefreshToken())) {
    useSession.setState({ status: 'signedOut', principal: null });
    return;
  }
  const outcome = await authSession.refresh();
  if (outcome === 'ok') {
    try {
      const principal = await loadPrincipal();
      await cachePrincipal(principal);
      useSession.setState({ status: 'signedIn', principal, offline: false, locked: lockOnBoot() });
      return;
    } catch {
      // fall through to the cached principal
    }
  }
  if (outcome === 'signed-out') return; // onSignedOut already moved the store
  const principal = await cachedPrincipal();
  useSession.setState(
    principal
      ? { status: 'signedIn', principal, offline: true, locked: lockOnBoot() }
      : { status: 'signedOut', principal: null },
  );
}

let lockOnBoot: () => boolean = () => false;
/** The app-lock module registers whether a cold start should begin locked. */
export function setLockOnBoot(fn: () => boolean) {
  lockOnBoot = fn;
}

/** After login / MFA / invite accept / org switch: keep the tokens, load the principal. */
export async function completeSignIn(tokens: TokenPair): Promise<Principal> {
  await authSession.accept(tokens);
  const principal = await loadPrincipal();
  await cachePrincipal(principal);
  useSession.setState({
    status: 'signedIn',
    principal,
    offline: false,
    preview: false,
    locked: false,
    signedOutReason: null,
  });
  return principal;
}

/** Re-read the principal (after profile or role changes). */
export async function reloadPrincipal(): Promise<void> {
  const principal = await loadPrincipal();
  await cachePrincipal(principal);
  useSession.setState({ principal });
}

const wipeHooks: (() => void | Promise<void>)[] = [];
/** Features register what they keep on the device (query cache, drafts, call store) to be wiped on sign-out. */
export function onSignOutWipe(hook: () => void | Promise<void>) {
  wipeHooks.push(hook);
}

async function wipeLocal(reason: 'revoked' | null) {
  activeOrganisationId = null;
  await Promise.allSettled(wipeHooks.map((hook) => hook()));
  await wipeEncryptedStorage().catch(() => undefined);
  useSession.setState({
    status: 'signedOut',
    principal: null,
    preview: false,
    locked: false,
    offline: false,
    signedOutReason: reason,
  });
}

/** User-initiated sign-out (MOB-SEC-08): revoke this device on the server, then wipe the phone. */
export async function signOut(): Promise<void> {
  if (!useSession.getState().preview) await authSession.signOut();
  await wipeLocal(null);
}

/**
 * For work the OS starts with no UI (a notification action while the app is killed, MOB-PUSH-15):
 * make sure there is a live access token for `organisationId`, refreshing from secure store if
 * needed. Returns false when the session is gone; the caller then opens the app instead.
 */
export async function ensureBackgroundSession(organisationId: string): Promise<boolean> {
  if (!installId) installId = await deviceId();
  if (!authSession.accessToken) {
    if (!(await authSession.hasRefreshToken())) return false;
    if ((await authSession.refresh()) !== 'ok') return false;
  }
  if (!activeOrganisationId) activeOrganisationId = organisationId;
  return activeOrganisationId === organisationId;
}

/**
 * For background work with no UI (the widget refresh, M12): the signed-in person from the phone's
 * cache, once their session is live. Null when signed out.
 */
export async function ensureBackgroundPrincipal(): Promise<Principal | null> {
  const principal = useSession.getState().principal ?? (await cachedPrincipal());
  if (!principal) return null;
  return (await ensureBackgroundSession(principal.organisationId)) ? principal : null;
}

/** Dev-only: preview a persona's shell without a server. */
export function signInPreview(role: string | null) {
  useSession.setState({
    status: 'signedIn',
    preview: true,
    principal: { ...PREVIEW_PRINCIPAL, role },
    signedOutReason: null,
  });
}

export { unwrap };
