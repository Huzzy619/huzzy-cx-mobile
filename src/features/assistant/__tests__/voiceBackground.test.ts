import { AppState } from 'react-native';

import { useCallBusy } from '@/stores/callBusy';

import { watchBackground, watchCallConflict } from '../voice/background';
import { NoticeBook, settledNotice, type NoticePlan } from '../voice/notices';
import { notificationIndicator } from '../voice/systemIndicator';
import { keepSignedIn, needsRefresh, secondsLeft } from '../voice/tokenKeepalive';

// The shared setup mock has no scheduling functions; this file needs them.
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  setNotificationCategoryAsync: jest.fn(async () => null),
  scheduleNotificationAsync: jest.fn(async () => 'kora-voice'),
  dismissNotificationAsync: jest.fn(async () => undefined),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));

const plan = (status: string, steps = [{ included: true, status: 'succeeded' }]): NoticePlan => ({
  id: 'p1',
  title: 'Move Ngozi to Billing.',
  status,
  steps,
});

describe('spoken notices (AK20)', () => {
  it('says a finished plan, and how far a failed one got', () => {
    expect(settledNotice(plan('succeeded'))).toBe("That's done. Move Ngozi to Billing.");
    const failed = settledNotice(
      plan('failed', [
        { included: true, status: 'succeeded' },
        { included: true, status: 'failed' },
      ]),
    );
    expect(failed).toMatch(/didn't finish: 1 of 2 steps done/);
    expect(settledNotice(plan('rejected'))).toBeNull();
    expect(settledNotice(plan('running'))).toBeNull();
  });

  it('says a plan once, and only when it was seen unfinished', () => {
    const book = new NoticeBook();
    expect(book.settle(undefined, plan('succeeded'), false)).toBeNull();
    expect(book.settle(plan('succeeded'), plan('succeeded'), false)).toBeNull();
    expect(book.settle(plan('running'), plan('succeeded'), false)).toBeTruthy();
    expect(book.settle(plan('running'), plan('succeeded'), false)).toBeNull();
  });

  it('holds a notice while Kora is answering', () => {
    const book = new NoticeBook();
    expect(book.settle(plan('running'), plan('succeeded'), true)).toBeNull();
    expect(book.drain()).toEqual(["That's done. Move Ngozi to Billing."]);
    expect(book.drain()).toEqual([]);
  });
});

describe('staying signed in during a long session', () => {
  const token = (exp: number) => `h.${btoa(JSON.stringify({ exp }))}.s`;
  const now = 1_000_000_000_000;

  it('refreshes a token shortly before it runs out', () => {
    expect(secondsLeft(token(now / 1000 + 300), now)).toBe(300);
    expect(needsRefresh(token(now / 1000 + 300), now)).toBe(false);
    expect(needsRefresh(token(now / 1000 + 60), now)).toBe(true);
    expect(needsRefresh('not-a-token', now)).toBe(false);
  });

  it('ends voice when the session is revoked, and stops refreshing', () => {
    jest.useFakeTimers();
    try {
      let listener: (token: string | null) => void = () => undefined;
      const refresh = jest.fn(async () => 'ok');
      const onSignedOut = jest.fn();
      const stop = keepSignedIn({
        getToken: () => token(now / 1000 + 30),
        refresh,
        onTokenChange: (next) => {
          listener = next;
          return () => undefined;
        },
        onSignedOut,
        now: () => now,
        everyMs: 1000,
      });
      jest.advanceTimersByTime(3000);
      expect(refresh).toHaveBeenCalledTimes(3);
      listener('rotated');
      expect(onSignedOut).not.toHaveBeenCalled();
      listener(null);
      expect(onSignedOut).toHaveBeenCalledTimes(1);
      stop();
      jest.advanceTimersByTime(3000);
      expect(refresh).toHaveBeenCalledTimes(3);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('background and calls', () => {
  it('reports the app leaving and returning to the foreground', () => {
    let handler: (status: string) => void = () => undefined;
    const remove = jest.fn();
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_event: string, next: never) => {
      handler = next;
      return { remove };
    }) as never);
    const seen: boolean[] = [];
    const stop = watchBackground((background) => seen.push(background));
    handler('background');
    handler('active');
    handler('inactive');
    expect(seen).toEqual([true, false, true]);
    stop();
    expect(remove).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('ends voice once when a call rings, and does not come back when it ends', () => {
    useCallBusy.setState({ busy: false });
    const end = jest.fn();
    const stop = watchCallConflict(end);
    useCallBusy.getState().set(true);
    expect(end).toHaveBeenCalledTimes(1);
    useCallBusy.getState().set(true);
    useCallBusy.getState().set(false);
    expect(end).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe('the lock-screen indicator', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Notifications = require('expo-notifications');

  beforeEach(() => {
    Notifications.scheduleNotificationAsync.mockClear();
  });

  it('shows nothing but "Kora is listening", with End and Mute', async () => {
    Notifications.getPermissionsAsync.mockResolvedValueOnce({ granted: true });
    await notificationIndicator.show({ muted: false });
    const request = Notifications.scheduleNotificationAsync.mock.calls[0][0];
    expect(request.content.title).toBe('Kora is listening');
    expect(request.content.body).toBe('Voice mode is on');
    expect(request.identifier).toBe('kora-voice');
    const [, actions] = Notifications.setNotificationCategoryAsync.mock.calls.at(-1);
    expect(actions.map((a: { identifier: string }) => a.identifier)).toEqual(['mute', 'end']);
  });

  it('says nothing when notifications are not allowed', async () => {
    await notificationIndicator.show({ muted: false });
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('turns the notification buttons into End and Mute, and ignores other notifications', () => {
    let handler: (response: unknown) => void = () => undefined;
    Notifications.addNotificationResponseReceivedListener.mockImplementationOnce((next: typeof handler) => {
      handler = next;
      return { remove: jest.fn() };
    });
    const seen: string[] = [];
    notificationIndicator.onAction((action) => seen.push(action));
    const response = (identifier: string, action: string) => ({
      actionIdentifier: action,
      notification: { request: { identifier } },
    });
    handler(response('kora-voice', 'end'));
    handler(response('kora-voice', 'mute'));
    handler(response('kora-voice', 'other'));
    handler(response('some-push', 'end'));
    expect(seen).toEqual(['end', 'mute']);
  });
});
