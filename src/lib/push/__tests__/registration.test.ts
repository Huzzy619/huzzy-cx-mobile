import * as Notifications from 'expo-notifications';

import { installPush, registerDevice } from '@/lib/push';
import { useSession } from '@/stores/session';

// The push glue imports the whole app shell; only the API call matters here. Jest hoists these mocks above the
// imports, so the slow first load of that shell happens outside the test's time limit.
const mockPut = jest.fn(async (_path: string, _init: unknown) => ({ error: undefined }));
jest.mock('@/lib/auth', () => ({
  api: { PUT: (path: string, init: unknown) => mockPut(path, init), POST: jest.fn() },
  authSession: { accessToken: null, hasRefreshToken: jest.fn(), refresh: jest.fn() },
  ensureBackgroundSession: jest.fn(),
  onSignOutWipe: jest.fn(),
}));
jest.mock('@modules/kora-ring', () => ({ KoraRing: { voipToken: () => null, onVoipToken: jest.fn() } }));
jest.mock('@/lib/realtime', () => ({ useRealtimeState: { getState: () => ({}) } }));
jest.mock('@/lib/widgets', () => ({ refreshWidgets: jest.fn() }));
jest.mock('@/lib/telemetry/sentry', () => ({ Sentry: { captureException: jest.fn() } }));
jest.mock('@/lib/haptics', () => ({ haptic: jest.fn() }));

const notifications = jest.mocked(Notifications);

/** iOS reports the token through the token event every time the app asks for it. */
function nativeTokenEventsOnEveryRequest() {
  let listener: ((token: { type: string; data: string }) => void) | undefined;
  notifications.addPushTokenListener.mockImplementation((callback) => {
    listener = callback as typeof listener;
    return { remove: jest.fn() };
  });
  let requests = 0;
  notifications.getDevicePushTokenAsync.mockImplementation(async () => {
    const token = { type: 'ios', data: 'apns-token' } as const;
    // Capped so a feedback loop fails the test instead of hanging it.
    if (++requests < 10) queueMicrotask(() => listener?.(token));
    return token as Notifications.DevicePushToken;
  });
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('push registration', () => {
  beforeEach(() => {
    mockPut.mockClear();
    notifications.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never);
    nativeTokenEventsOnEveryRequest();
  });

  it('sends a token once, even though asking for it fires the token event', async () => {
    useSession.setState({ status: 'signedIn', preview: false, principal: { organisationId: 'org-1' } as never });
    installPush();
    await flush();

    await registerDevice();
    await flush();

    expect(mockPut).toHaveBeenCalledTimes(1);
    expect(notifications.getDevicePushTokenAsync.mock.calls.length).toBeLessThan(5);
  });
});
