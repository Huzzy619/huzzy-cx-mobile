import {
  BACKGROUND_GRACE_MS,
  CLOSE,
  RealtimeClient,
  WATCH_HEARTBEAT_MS,
  backoffDelay,
  type ConnectionState,
} from '../client';

class FakeSocket {
  readyState = 0;
  sent: Record<string, unknown>[] = [];
  closedWith: number | null = null;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  constructor(
    readonly url: string,
    readonly headers: Record<string, string>,
  ) {}
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close(code = 1000) {
    this.closedWith = code;
    this.readyState = 3;
  }
  // test helpers
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  frame(frame: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify({ payload: {}, ...frame }) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

function setup(token: string | null = 'access-1') {
  const sockets: FakeSocket[] = [];
  const states: ConnectionState[] = [];
  const onGap = jest.fn();
  let current = token;
  const refresh = jest.fn(async () => {
    current = 'access-2';
    return true;
  });
  const client = new RealtimeClient({
    url: 'ws://api.test/ws/v1/workspace',
    headers: () => ({ 'X-Kora-Client': 'mobile/1.0.0 (ios)' }),
    getToken: () => current,
    refresh,
    createSocket: (url, headers) => {
      const socket = new FakeSocket(url, headers);
      sockets.push(socket);
      return socket;
    },
    onState: (s) => states.push(s),
    onGap,
    random: () => 0,
  });
  const last = () => sockets[sockets.length - 1];
  const goLive = async () => {
    await flush();
    last().open();
    last().frame({ type: 'auth.ok', payload: { heartbeat_interval_s: 30 } });
  };
  return { client, sockets, states, onGap, refresh, last, goLive };
}

const flush = () => Promise.resolve().then(() => Promise.resolve());

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('authenticates in the first frame, sends the client header, goes live', async () => {
  const { client, last, states, goLive } = setup();
  client.start();
  await goLive();
  expect(last().headers['X-Kora-Client']).toBe('mobile/1.0.0 (ios)');
  expect(last().url).not.toContain('token');
  expect(last().sent[0]).toEqual({ type: 'auth', token: 'access-1' });
  expect(states).toEqual(['connecting', 'live']);
  jest.advanceTimersByTime(24_000);
  expect(last().sent).toContainEqual({ type: 'ping' });
});

it('delivers frames to subscribers, once, and hides control frames', async () => {
  const { client, last, goLive } = setup();
  const seen: string[] = [];
  client.subscribe('interaction.updated', (f) => seen.push(String(f.payload.interaction_id)));
  client.subscribe('pong', () => seen.push('pong'));
  client.start();
  await goLive();
  last().frame({ type: 'interaction.updated', payload: { interaction_id: 'a' }, id: 'f1', ts: 10 });
  last().frame({ type: 'interaction.updated', payload: { interaction_id: 'a' }, id: 'f1', ts: 10 });
  last().frame({ type: 'pong' });
  expect(seen).toEqual(['a']);
});

it('re-sends a rotated token in-band', async () => {
  const { client, last, goLive } = setup();
  client.start();
  await goLive();
  client.tokenChanged('access-9');
  expect(last().sent).toContainEqual({ type: 'auth', token: 'access-9' });
});

it('reconnects with backoff and resumes from the last frame ts', async () => {
  const { client, sockets, last, goLive, states } = setup();
  client.start();
  await goLive();
  last().frame({ type: 'campaign.updated', id: 'f1', ts: 1234 });
  last().drop();
  expect(states.at(-1)).toBe('reconnecting');
  expect(backoffDelay(1, () => 0)).toBe(500);
  jest.advanceTimersByTime(500);
  await goLive();
  expect(sockets).toHaveLength(2);
  expect(last().sent).toContainEqual({ type: 'resume', payload: { since: 1234, last_id: 'f1' } });
});

it('asks for a full refetch on resume.gap, or when nothing was received before the drop', async () => {
  const { client, last, goLive, onGap } = setup();
  client.start();
  await goLive();
  last().drop();
  jest.advanceTimersByTime(500);
  await goLive();
  expect(onGap).toHaveBeenCalledTimes(1); // no ts to resume from
  last().frame({ type: 'resume.gap' });
  expect(onGap).toHaveBeenCalledTimes(2);
});

it('refreshes after an auth close, stops on forbidden', async () => {
  const { client, last, goLive, refresh, states } = setup();
  client.start();
  await goLive();
  last().drop(CLOSE.revoked);
  expect(refresh).toHaveBeenCalled();
  jest.advanceTimersByTime(500);
  await goLive();
  expect(last().sent[0]).toEqual({ type: 'auth', token: 'access-2' });
  last().drop(CLOSE.forbidden);
  expect(states.at(-1)).toBe('failed');
  jest.advanceTimersByTime(60_000);
  await flush();
  expect(last().readyState).toBe(3);
});

it('drops the socket after the background grace period and reconnects on foreground', async () => {
  const { client, sockets, last, goLive } = setup();
  client.start();
  await goLive();
  client.setBackground(true);
  jest.advanceTimersByTime(BACKGROUND_GRACE_MS - 1);
  expect(last().closedWith).toBeNull();
  jest.advanceTimersByTime(1);
  expect(last().closedWith).toBe(1000);
  client.setBackground(false);
  await goLive();
  expect(sockets).toHaveLength(2);
});

it('a quick trip to the background keeps the socket', async () => {
  const { client, sockets, last, goLive } = setup();
  client.start();
  await goLive();
  client.setBackground(true);
  jest.advanceTimersByTime(5_000);
  client.setBackground(false);
  jest.advanceTimersByTime(BACKGROUND_GRACE_MS);
  expect(last().closedWith).toBeNull();
  expect(sockets).toHaveLength(1);
});

it('shows offline at once and reconnects immediately when the network returns', async () => {
  const { client, sockets, last, goLive, states } = setup();
  client.start();
  await goLive();
  client.setOnline(false);
  last().drop();
  expect(states.at(-1)).toBe('offline');
  jest.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(1); // no retries while offline
  client.setOnline(true);
  await goLive();
  expect(sockets).toHaveLength(2);
  expect(states.at(-1)).toBe('live');
});

it('fetches a token first when none is in memory', async () => {
  const { client, last, refresh, goLive } = setup(null);
  client.start();
  await goLive();
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(last().sent[0]).toEqual({ type: 'auth', token: 'access-2' });
});

it('stop closes the socket and returns to idle', async () => {
  const { client, last, goLive, states } = setup();
  client.start();
  await goLive();
  client.stop();
  expect(last().closedWith).toBe(1000);
  expect(states.at(-1)).toBe('idle');
});

describe('following a live conversation (AK06)', () => {
  const watches = (socket: FakeSocket) => socket.sent.filter((frame) => frame.type === 'watch');

  it('watches once for two components, beats every 20 s, and unwatches when the last stops', async () => {
    const { client, last, goLive } = setup();
    client.start();
    await goLive();
    const stopCard = client.watch('call-1');
    const stopSheet = client.watch('call-1');
    expect(watches(last())).toEqual([{ type: 'watch', payload: { interaction_id: 'call-1' } }]);

    jest.advanceTimersByTime(WATCH_HEARTBEAT_MS);
    expect(watches(last())).toHaveLength(2);

    stopCard();
    stopCard(); // twice is harmless
    expect(last().sent.some((frame) => frame.type === 'unwatch')).toBe(false);
    stopSheet();
    expect(last().sent.at(-1)).toEqual({ type: 'unwatch', payload: { interaction_id: 'call-1' } });
    expect(client.watched()).toEqual([]);
  });

  it('follows again on the new socket after a reconnect', async () => {
    const { client, last, goLive } = setup();
    client.start();
    await goLive();
    client.watch('call-1');
    last().drop();
    jest.advanceTimersByTime(1000);
    await goLive();
    expect(watches(last())).toEqual([{ type: 'watch', payload: { interaction_id: 'call-1' } }]);
  });

  it('pauses the heartbeat in background', async () => {
    const { client, last, goLive } = setup();
    client.start();
    await goLive();
    client.watch('call-1');
    client.setBackground(true);
    jest.advanceTimersByTime(WATCH_HEARTBEAT_MS);
    expect(watches(last())).toHaveLength(1);
  });
});
