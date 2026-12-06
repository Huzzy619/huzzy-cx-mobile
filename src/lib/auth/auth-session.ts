import { SECURE_KEYS, type SecureStorage } from '@/lib/storage/secure';

/**
 * Token custody for the app (MOB-SEC-02/05/06/07). The access token lives in memory only; the refresh
 * token in secure store. `refresh()` is single-flight: concurrent callers share one network call, so a burst
 * of 401s rotates the refresh token exactly once.
 *
 * Pure TypeScript with injected fetch and storage so it is unit-tested without a device.
 */
export type TokenPair = {
  access_token: string;
  refresh_token?: string | null;
  expires_in?: number;
};

export type RefreshOutcome = 'ok' | 'signed-out' | 'offline';

export type AuthSessionOptions = {
  baseUrl: string;
  storage: SecureStorage;
  getDeviceId: () => Promise<string>;
  /** Headers every auth call carries (client header, device headers). */
  baseHeaders: () => Promise<Record<string, string>>;
  fetch?: typeof globalThis.fetch;
  /** Called once when the server rejects the session (refresh 401) — the app wipes and shows sign-in. */
  onSignedOut?: (reason: 'refresh_rejected') => void;
};

export class AuthSession {
  private _access: string | null = null;
  private readonly tokenListeners = new Set<(token: string | null) => void>();

  /** Every access-token change (refresh, sign-in, sign-out) goes through here. */
  private get access(): string | null {
    return this._access;
  }
  private set access(token: string | null) {
    if (token === this._access) return;
    this._access = token;
    this.tokenListeners.forEach((listener) => listener(token));
  }

  /** e.g. the realtime socket re-authenticates in-band when the token rotates. */
  onAccessTokenChange(listener: (token: string | null) => void): () => void {
    this.tokenListeners.add(listener);
    return () => this.tokenListeners.delete(listener);
  }
  private inflight: Promise<RefreshOutcome> | null = null;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(private readonly options: AuthSessionOptions) {
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  get accessToken(): string | null {
    return this.access;
  }

  async hasRefreshToken(): Promise<boolean> {
    return Boolean(await this.options.storage.get(SECURE_KEYS.refreshToken));
  }

  /** Store a token pair from login / MFA / org switch / password change. */
  async accept(tokens: TokenPair): Promise<void> {
    this.access = tokens.access_token || null;
    if (tokens.refresh_token) await this.options.storage.set(SECURE_KEYS.refreshToken, tokens.refresh_token);
  }

  /** Single-flight refresh. `offline` keeps the stored token so a later attempt can succeed. */
  refresh(): Promise<RefreshOutcome> {
    if (!this.inflight) {
      this.inflight = this.doRefresh().finally(() => {
        this.inflight = null;
      });
    }
    return this.inflight;
  }

  private async doRefresh(): Promise<RefreshOutcome> {
    const refreshToken = await this.options.storage.get(SECURE_KEYS.refreshToken);
    if (!refreshToken) {
      this.access = null;
      return 'signed-out';
    }
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.options.baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { ...(await this.options.baseHeaders()), 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken, device_id: await this.options.getDeviceId() }),
      });
    } catch {
      return 'offline';
    }
    if (response.status === 401 || response.status === 403) {
      await this.clear();
      this.options.onSignedOut?.('refresh_rejected');
      return 'signed-out';
    }
    if (!response.ok) return 'offline';
    const body = (await response.json()) as TokenPair;
    await this.accept(body);
    return 'ok';
  }

  /** Best-effort server logout for this device (MOB-SEC-08), then local token wipe. */
  async signOut(): Promise<void> {
    const refreshToken = await this.options.storage.get(SECURE_KEYS.refreshToken);
    if (this.access) {
      try {
        await this.fetchImpl(`${this.options.baseUrl}/api/v1/auth/logout`, {
          method: 'POST',
          headers: {
            ...(await this.options.baseHeaders()),
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.access}`,
          },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
      } catch {
        // Offline sign-out still wipes the phone; the server session expires on its own or is revoked
        // from Devices on another device.
      }
    }
    await this.clear();
  }

  async clear(): Promise<void> {
    this.access = null;
    await this.options.storage.remove(SECURE_KEYS.refreshToken);
  }
}
