/**
 * The one workspace socket (MOB-RT-10…13). A port of web's `src/lib/realtime.ts` with the same
 * protocol (first-frame auth, in-band token refresh, ping, backoff with jitter, close codes), plus
 * the mobile additions: background grace disconnect, reconnect on foreground and on network return,
 * and `resume` so a short absence replays missed frames instead of refetching everything.
 *
 * Pure TypeScript with injected socket / token / clock so it is unit-tested without a device.
 */

export type ConnectionState = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'offline' | 'failed';

export type Frame = { type: string; payload: Record<string, unknown>; id?: string; ts?: number };

type SocketLike = {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: ((event: unknown) => void) | null;
};

export type RealtimeOptions = {
  url: string;
  headers: () => Record<string, string>;
  getToken: () => string | null;
  /** Refreshes the session; resolves with whether a fresh token is now available. */
  refresh: () => Promise<boolean>;
  createSocket?: (url: string, headers: Record<string, string>) => SocketLike;
  onState?: (state: ConnectionState) => void;
  /** Frames were missed and could not be replayed: refetch everything shown. */
  onGap?: () => void;
  random?: () => number;
  now?: () => number;
};

const OPEN = 1;
export const CLOSE = { unauthenticated: 4001, forbidden: 4003, revoked: 4009 } as const;
const CONTROL = new Set(['auth.ok', 'auth.expired', 'auth.revoked', 'pong', 'resume.ok', 'resume.gap', 'presence']);
export const BACKGROUND_GRACE_MS = 30_000;
/** The server forgets a live viewer after 45 s; say "still here" well before (AK06). */
export const WATCH_HEARTBEAT_MS = 20_000;
const FAILED_AFTER_MS = 60_000;

export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(30_000, 1000 * 2 ** Math.min(attempt - 1, 5));
  return base / 2 + random() * (base / 2);
}

export class RealtimeClient {
  private socket: SocketLike | null = null;
  private wanted = false;
  private background = false;
  private online = true;
  private authenticated = false;
  private everLive = false;
  private attempts = 0;
  /** Server `ts` and `id` of the last frame received; sent on `resume` (since is inclusive). */
  private lastTs: number | null = null;
  private lastId: string | null = null;
  private seen = new Set<string>();
  private timers: Record<'retry' | 'failed' | 'ping' | 'grace' | 'watch', ReturnType<typeof setTimeout> | undefined> = {
    retry: undefined,
    failed: undefined,
    ping: undefined,
    grace: undefined,
    watch: undefined,
  };
  /** Live conversations followed (AK06), with how many components follow each. */
  private watching = new Map<string, number>();
  private handlers = new Map<string, Set<(frame: Frame) => void>>();
  state: ConnectionState = 'idle';

  constructor(private readonly options: RealtimeOptions) {}

  // --- public API ---------------------------------------------------------

  start() {
    if (this.wanted) return;
    this.wanted = true;
    this.attempts = 0;
    void this.open();
  }

  stop() {
    this.wanted = false;
    this.clearAll();
    this.authenticated = false;
    this.lastTs = null;
    this.lastId = null;
    this.seen.clear();
    this.watching.clear();
    const socket = this.socket;
    this.socket = null;
    socket?.close(1000, 'stop');
    this.setState('idle');
  }

  subscribe(type: string, handler: (frame: Frame) => void): () => void {
    const set = this.handlers.get(type) ?? new Set();
    set.add(handler);
    this.handlers.set(type, set);
    return () => set.delete(handler);
  }

  /**
   * Follow a live conversation: its `transcript.delta` and `assistant.live.summary` frames arrive
   * while at least one component follows it. Followed again after every reconnect; the heartbeat
   * pauses in background (the server lets the viewer lapse). Returns the stop function.
   */
  watch(interactionId: string): () => void {
    const count = this.watching.get(interactionId) ?? 0;
    this.watching.set(interactionId, count + 1);
    if (count === 0) this.sendWatch(interactionId);
    if (this.timers.watch === undefined) {
      this.timers.watch = setInterval(() => {
        if (!this.background) this.watching.forEach((_n, id) => this.sendWatch(id));
      }, WATCH_HEARTBEAT_MS);
    }
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      const left = (this.watching.get(interactionId) ?? 1) - 1;
      if (left > 0) {
        this.watching.set(interactionId, left);
        return;
      }
      this.watching.delete(interactionId);
      this.send({ type: 'unwatch', payload: { interaction_id: interactionId } });
      if (this.watching.size === 0) {
        clearInterval(this.timers.watch);
        this.timers.watch = undefined;
      }
    };
  }

  /** Live conversations followed now (tests and diagnostics). */
  watched(): string[] {
    return [...this.watching.keys()];
  }

  /** Call when the access token rotates so the open socket re-authenticates in-band. */
  tokenChanged(token: string | null) {
    if (token && this.authenticated) this.send({ type: 'auth', token });
  }

  /** AppState: drop the socket after a grace period in background; reconnect at once on return. */
  setBackground(background: boolean) {
    if (this.background === background) return;
    this.background = background;
    clearTimeout(this.timers.grace);
    if (background) {
      this.timers.grace = setTimeout(() => {
        const socket = this.socket;
        this.socket = null;
        this.authenticated = false;
        this.clearSession();
        clearTimeout(this.timers.retry);
        socket?.close(1000, 'background');
      }, BACKGROUND_GRACE_MS);
    } else if (this.wanted && !this.socket) {
      this.attempts = 0;
      void this.open();
    }
  }

  /** NetInfo: offline is shown at once; returning connectivity retries immediately. */
  setOnline(online: boolean) {
    if (this.online === online) return;
    this.online = online;
    if (!online) {
      clearTimeout(this.timers.retry);
      if (this.wanted) this.setState('offline');
      return;
    }
    if (this.wanted && !this.background && !this.authenticated) {
      clearTimeout(this.timers.retry);
      this.attempts = 0;
      void this.open();
    }
  }

  // --- internals ----------------------------------------------------------

  private setState(state: ConnectionState) {
    if (this.state === state) return;
    this.state = state;
    this.options.onState?.(state);
  }

  private sendWatch(interactionId: string) {
    this.send({ type: 'watch', payload: { interaction_id: interactionId } });
  }

  private send(frame: Record<string, unknown>) {
    if (this.socket?.readyState === OPEN) this.socket.send(JSON.stringify(frame));
  }

  private clearSession() {
    clearInterval(this.timers.ping);
    this.timers.ping = undefined;
  }

  private clearAll() {
    for (const key of Object.keys(this.timers) as (keyof typeof this.timers)[]) {
      clearTimeout(this.timers[key]);
      this.timers[key] = undefined;
    }
  }

  private async open() {
    if (!this.wanted || this.background || this.socket) return;
    if (!this.online) {
      this.setState('offline');
      return;
    }
    let token = this.options.getToken();
    if (!token && (await this.options.refresh())) token = this.options.getToken();
    if (!this.wanted || this.background || this.socket) return;
    if (!token) {
      this.scheduleReconnect();
      return;
    }
    this.setState(this.attempts === 0 && !this.everLive ? 'connecting' : 'reconnecting');
    const create = this.options.createSocket ?? defaultSocket;
    const socket = create(this.options.url, this.options.headers());
    this.socket = socket;
    this.authenticated = false;
    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'auth', token: this.options.getToken() ?? token }));
    };
    socket.onmessage = (event) => this.receive(event.data);
    socket.onerror = () => undefined;
    socket.onclose = (event) => this.closed(socket, event.code);
  }

  private receive(data: unknown) {
    let frame: Frame;
    try {
      frame = JSON.parse(String(data)) as Frame;
    } catch {
      return;
    }
    if (!frame || typeof frame.type !== 'string') return;
    if (frame.type === 'auth.ok') this.authOk(frame.payload ?? {});
    if (frame.type === 'resume.gap') this.options.onGap?.();
    if (frame.id) {
      if (this.seen.has(frame.id)) return; // replayed twice (live + resume)
      this.seen.add(frame.id);
      if (this.seen.size > 1000) this.seen = new Set([...this.seen].slice(-500));
    }
    if (typeof frame.ts === 'number' && frame.ts >= (this.lastTs ?? 0)) {
      this.lastTs = frame.ts;
      this.lastId = frame.id ?? null;
    }
    if (CONTROL.has(frame.type)) return;
    this.handlers.get(frame.type)?.forEach((handler) => handler({ ...frame, payload: frame.payload ?? {} }));
    this.handlers.get('*')?.forEach((handler) => handler({ ...frame, payload: frame.payload ?? {} }));
  }

  private authOk(payload: Record<string, unknown>) {
    const firstAuth = !this.authenticated;
    const wasAway = this.everLive;
    this.authenticated = true;
    this.everLive = true;
    this.attempts = 0;
    clearTimeout(this.timers.failed);
    this.setState('live');
    const interval = Number(payload.heartbeat_interval_s) || 30;
    clearInterval(this.timers.ping);
    this.timers.ping = setInterval(() => this.send({ type: 'ping' }), Math.max(5, interval * 0.8) * 1000);
    // A new socket follows the same live conversations.
    if (firstAuth) this.watching.forEach((_n, id) => this.sendWatch(id));
    if (firstAuth && wasAway) {
      if (this.lastTs !== null)
        this.send({
          type: 'resume',
          payload: { since: this.lastTs, ...(this.lastId ? { last_id: this.lastId } : {}) },
        });
      else this.options.onGap?.();
    }
  }

  private closed(socket: SocketLike, code: number) {
    if (this.socket !== socket) return;
    this.socket = null;
    this.authenticated = false;
    this.clearSession();
    if (!this.wanted || this.background) return;
    if (code === CLOSE.forbidden) {
      clearTimeout(this.timers.failed);
      this.setState('failed');
      return;
    }
    if (code === CLOSE.unauthenticated || code === CLOSE.revoked) void this.options.refresh();
    this.scheduleReconnect();
  }

  private scheduleReconnect() {
    if (!this.wanted || this.background) return;
    if (!this.online) {
      this.setState('offline');
      return;
    }
    this.attempts += 1;
    this.setState('reconnecting');
    if (this.attempts === 1) {
      clearTimeout(this.timers.failed);
      this.timers.failed = setTimeout(() => {
        if (this.state !== 'live') this.setState('failed');
      }, FAILED_AFTER_MS);
    }
    clearTimeout(this.timers.retry);
    this.timers.retry = setTimeout(() => void this.open(), backoffDelay(this.attempts, this.options.random));
  }
}

/** React Native's WebSocket takes headers as a third argument (not in the DOM type). */
function defaultSocket(url: string, headers: Record<string, string>): SocketLike {
  const Ctor = WebSocket as unknown as new (
    url: string,
    protocols: string[] | undefined,
    options: { headers: Record<string, string> },
  ) => SocketLike;
  return new Ctor(url, undefined, { headers });
}
