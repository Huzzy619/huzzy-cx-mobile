import { createApiClient } from '@/api/client';
import { AuthSession } from '@/lib/auth/auth-session';
import { SECURE_KEYS, type SecureKey, type SecureStorage } from '@/lib/storage/secure';

function memoryStorage(
  initial: Partial<Record<SecureKey, string>> = {},
): SecureStorage & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => {
      data.set(key, value);
    },
    remove: async (key) => {
      data.delete(key);
    },
  };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A tiny fake API: /auth/refresh rotates tokens; other routes need the current access token. */
function fakeApi(options: { refreshStatus?: number } = {}) {
  let generation = 0;
  const calls: { url: string; auth: string | null; body?: string }[] = [];
  const fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const body = request.method === 'POST' ? await request.clone().text() : undefined;
    calls.push({ url: request.url, auth: request.headers.get('Authorization'), body });
    if (request.url.endsWith('/api/v1/auth/refresh')) {
      await new Promise((r) => setTimeout(r, 5));
      if (options.refreshStatus && options.refreshStatus !== 200) return json(options.refreshStatus, { detail: 'no' });
      generation += 1;
      return json(200, {
        access_token: `access-${generation}`,
        refresh_token: `refresh-${generation}`,
        expires_in: 900,
      });
    }
    if (request.url.endsWith('/api/v1/auth/logout')) return json(200, { status: 'logged_out' });
    const ok = request.headers.get('Authorization') === `Bearer access-${generation}` && generation > 0;
    return ok ? json(200, { role: 'agent', organisation_id: 'org-1' }) : json(401, { detail: 'expired' });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}

function setup(options: { refreshStatus?: number; refreshToken?: string | null } = {}) {
  const { fetch, calls } = fakeApi(options);
  const storage = memoryStorage(
    options.refreshToken === null ? {} : { [SECURE_KEYS.refreshToken]: options.refreshToken ?? 'refresh-0' },
  );
  const onSignedOut = jest.fn();
  const session = new AuthSession({
    baseUrl: 'http://api.test',
    storage,
    getDeviceId: async () => 'device-1',
    baseHeaders: async () => ({ 'X-Kora-Client': 'mobile/1.0.0 (ios)' }),
    fetch,
    onSignedOut,
  });
  const onUpgradeRequired = jest.fn();
  const client = createApiClient({
    baseUrl: 'http://api.test',
    clientHeader: 'mobile/1.0.0 (ios)',
    getAccessToken: () => session.accessToken,
    refresh: async () => (await session.refresh()) === 'ok',
    onUpgradeRequired,
    fetch,
  });
  return { session, client, storage, calls, onSignedOut, onUpgradeRequired };
}

describe('AuthSession.refresh', () => {
  it('rotates the stored refresh token and sends the device id in the body', async () => {
    const { session, storage, calls } = setup();
    await expect(session.refresh()).resolves.toBe('ok');
    expect(session.accessToken).toBe('access-1');
    expect(storage.data.get(SECURE_KEYS.refreshToken)).toBe('refresh-1');
    expect(JSON.parse(calls[0].body ?? '{}')).toEqual({ refresh_token: 'refresh-0', device_id: 'device-1' });
  });

  it('is single-flight: concurrent callers share one network call', async () => {
    const { session, calls } = setup();
    const results = await Promise.all([session.refresh(), session.refresh(), session.refresh()]);
    expect(results).toEqual(['ok', 'ok', 'ok']);
    expect(calls.filter((c) => c.url.endsWith('/refresh'))).toHaveLength(1);
  });

  it('signs out and wipes the token when the server rejects it', async () => {
    const { session, storage, onSignedOut } = setup({ refreshStatus: 401 });
    await expect(session.refresh()).resolves.toBe('signed-out');
    expect(storage.data.has(SECURE_KEYS.refreshToken)).toBe(false);
    expect(onSignedOut).toHaveBeenCalledWith('refresh_rejected');
  });

  it('keeps the token when the network fails (offline)', async () => {
    const storage = memoryStorage({ [SECURE_KEYS.refreshToken]: 'keep-me' });
    const session = new AuthSession({
      baseUrl: 'http://api.test',
      storage,
      getDeviceId: async () => 'd',
      baseHeaders: async () => ({}),
      fetch: jest.fn(async () => {
        throw new TypeError('Network request failed');
      }) as unknown as typeof globalThis.fetch,
    });
    await expect(session.refresh()).resolves.toBe('offline');
    expect(storage.data.get(SECURE_KEYS.refreshToken)).toBe('keep-me');
  });

  it('reports signed-out without a stored token', async () => {
    const { session, calls } = setup({ refreshToken: null });
    await expect(session.refresh()).resolves.toBe('signed-out');
    expect(calls).toHaveLength(0);
  });
});

describe('client 401 handling', () => {
  it('refreshes once for a burst of 401s, then retries each request', async () => {
    const { client, calls } = setup();
    const results = await Promise.all([
      client.GET('/api/v1/auth/me'),
      client.GET('/api/v1/auth/me'),
      client.GET('/api/v1/auth/me'),
    ]);
    expect(results.map((r) => r.response.status)).toEqual([200, 200, 200]);
    expect(calls.filter((c) => c.url.endsWith('/refresh'))).toHaveLength(1);
    const retried = calls.filter((c) => c.url.endsWith('/auth/me') && c.auth === 'Bearer access-1');
    expect(retried).toHaveLength(3);
  });

  it('returns the 401 when the refresh is rejected', async () => {
    const { client, onSignedOut } = setup({ refreshStatus: 401 });
    const result = await client.GET('/api/v1/auth/me');
    expect(result.response.status).toBe(401);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
  });

  it('never refreshes for auth endpoints', async () => {
    const { client, calls } = setup();
    await client.POST('/api/v1/auth/login', { body: { email: 'a@b.test', password: 'x' } });
    expect(calls.filter((c) => c.url.endsWith('/refresh'))).toHaveLength(0);
  });
});

describe('upgrade required', () => {
  it('reports min version and store link on 426', async () => {
    const fetch = jest.fn(async () =>
      json(426, { code: 'upgrade_required', min_version: '2.0.0', store_url: 'https://store.test/kora' }),
    ) as unknown as typeof globalThis.fetch;
    const onUpgradeRequired = jest.fn();
    const client = createApiClient({ baseUrl: 'http://api.test', clientHeader: 'x', fetch, onUpgradeRequired });
    const result = await client.GET('/api/v1/auth/me');
    expect(result.response.status).toBe(426);
    expect(onUpgradeRequired).toHaveBeenCalledWith({ min_version: '2.0.0', store_url: 'https://store.test/kora' });
  });
});

describe('AuthSession.signOut', () => {
  it('revokes this device on the server with its refresh token, then wipes it', async () => {
    const { session, storage, calls } = setup();
    await session.refresh();
    await session.signOut();
    const logout = calls.find((c) => c.url.endsWith('/logout'));
    expect(logout?.auth).toBe('Bearer access-1');
    expect(JSON.parse(logout?.body ?? '{}')).toEqual({ refresh_token: 'refresh-1' });
    expect(storage.data.has(SECURE_KEYS.refreshToken)).toBe(false);
    expect(session.accessToken).toBeNull();
  });
});
