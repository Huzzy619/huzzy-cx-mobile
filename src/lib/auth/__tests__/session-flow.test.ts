/**
 * Boot state machine and sign-out wipe (M02 exit criteria): cold start with/without a refresh token,
 * offline restore from the encrypted cache, server revocation, user sign-out, preview mode.
 */
const mockSecure = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: async (k: string) => mockSecure.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockSecure.set(k, v),
  deleteItemAsync: async (k: string) => void mockSecure.delete(k),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => '11111111-2222-3333-4444-555555555555' }));
jest.mock('expo-device', () => ({ modelName: 'Test Phone' }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.0.0' }));

type Handler = (request: Request) => Response | Promise<Response>;
let handler: Handler = () => json(500, {});
const requests: Request[] = [];
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = input instanceof Request ? input : new Request(String(input), init);
  requests.push(request);
  return handler(request);
}) as unknown as typeof fetch;

const ME = {
  user_id: 'u-1',
  email: 'ada@acme.test',
  full_name: 'Ada Obi',
  role: 'agent',
  organisation_id: 'org-1',
  permissions: [],
  mfa_enabled: false,
  email_verified: true,
};

/** A healthy server: refresh rotates, /me and the organisation answer. */
const healthy: Handler = (req) => {
  const path = new URL(req.url).pathname;
  if (path === '/api/v1/auth/refresh') return json(200, { access_token: 'a2', refresh_token: 'r2', expires_in: 900 });
  if (path === '/api/v1/auth/me') return json(200, ME);
  if (path === '/api/v1/org-1/organisations/me') return json(200, { name: 'Acme' });
  if (path === '/api/v1/auth/logout') return json(200, { status: 'logged_out' });
  return json(404, { detail: 'nope' });
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const auth = require('@/lib/auth') as typeof import('@/lib/auth');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { useSession } = require('@/stores/session') as typeof import('@/stores/session');

const paths = () => requests.map((r) => new URL(r.url).pathname);

beforeEach(async () => {
  requests.length = 0;
  handler = healthy;
  await auth.authSession.clear();
  mockSecure.clear();
  useSession.setState({
    status: 'booting',
    principal: null,
    preview: false,
    offline: false,
    locked: false,
    signedOutReason: null,
  });
});

describe('boot', () => {
  it('goes to signedOut without a refresh token and makes no requests', async () => {
    await auth.boot();
    expect(useSession.getState().status).toBe('signedOut');
    expect(requests).toHaveLength(0);
  });

  it('refreshes first, then loads the principal (MOB-SEC-06)', async () => {
    mockSecure.set('kora.refresh_token', 'r1');
    await auth.boot();
    expect(paths().slice(0, 3)).toEqual(['/api/v1/auth/refresh', '/api/v1/auth/me', '/api/v1/org-1/organisations/me']);
    const refreshBody = JSON.parse(await requests[0].clone().text());
    expect(refreshBody).toMatchObject({ refresh_token: 'r1', device_id: '11111111-2222-3333-4444-555555555555' });
    expect(useSession.getState()).toMatchObject({
      status: 'signedIn',
      offline: false,
      principal: { userId: 'u-1', role: 'agent', organisationName: 'Acme' },
    });
  });

  it('restores the cached principal when offline', async () => {
    mockSecure.set('kora.refresh_token', 'r1');
    await auth.boot(); // caches the principal
    useSession.setState({ status: 'booting', principal: null });
    handler = () => {
      throw new TypeError('Network request failed');
    };
    await auth.boot();
    expect(useSession.getState()).toMatchObject({ status: 'signedIn', offline: true, principal: { userId: 'u-1' } });
  });

  it('signs out with reason "revoked" when the server rejects the refresh token', async () => {
    mockSecure.set('kora.refresh_token', 'r1');
    handler = () => json(401, { detail: 'revoked' });
    await auth.boot();
    await new Promise((r) => setTimeout(r, 0));
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', principal: null, signedOutReason: 'revoked' });
    expect(mockSecure.has('kora.refresh_token')).toBe(false);
  });
});

describe('sign-out', () => {
  it('revokes on the server, runs wipe hooks and clears the cache', async () => {
    const hook = jest.fn();
    auth.onSignOutWipe(hook);
    await auth.completeSignIn({ access_token: 'a1', refresh_token: 'r1', expires_in: 900 } as never);
    expect(useSession.getState().status).toBe('signedIn');

    await auth.signOut();
    expect(paths()).toContain('/api/v1/auth/logout');
    expect(hook).toHaveBeenCalled();
    expect(mockSecure.has('kora.refresh_token')).toBe(false);
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', principal: null, signedOutReason: null });

    // Nothing cached survives: an offline boot has nothing to restore.
    handler = () => {
      throw new TypeError('offline');
    };
    mockSecure.set('kora.refresh_token', 'stale');
    await auth.boot();
    expect(useSession.getState().status).toBe('signedOut');
  });

  it('preview sign-out never calls the server', async () => {
    auth.signInPreview('supervisor');
    expect(useSession.getState()).toMatchObject({
      status: 'signedIn',
      preview: true,
      principal: { role: 'supervisor' },
    });
    await auth.signOut();
    expect(requests).toHaveLength(0);
    expect(useSession.getState().status).toBe('signedOut');
  });
});
