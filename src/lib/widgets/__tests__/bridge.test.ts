import { useSession, type Principal } from '@/stores/session';

const mockWrite = jest.fn();
const mockGet = jest.fn();
const mockWipeHooks: (() => void)[] = [];

jest.mock('@modules/kora-widgets', () => ({
  KoraWidgets: {
    available: true,
    writeSnapshot: (json: string) => mockWrite(json),
    clearSnapshot: jest.fn(),
    onPushToStartToken: () => ({ remove: jest.fn() }),
    onQueueActivityToken: () => ({ remove: jest.fn() }),
    onQueueActivityDismissed: () => ({ remove: jest.fn() }),
  },
}));
jest.mock('@/lib/auth', () => ({
  api: { GET: (...args: unknown[]) => mockGet(...args), PUT: jest.fn(async () => ({})), POST: jest.fn() },
  ensureBackgroundPrincipal: jest.fn(async () => null),
  onSignOutWipe: (hook: () => void) => mockWipeHooks.push(hook),
}));
jest.mock('@/lib/linking/link-key', () => ({ linkKey: () => 'test-key' }));
jest.mock('expo-background-task', () => ({
  registerTaskAsync: jest.fn(async () => undefined),
  unregisterTaskAsync: jest.fn(async () => undefined),
  BackgroundTaskResult: { Success: 1, Failed: 2 },
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('@/lib/config', () => ({ config: { appEnv: 'development' } }));

// eslint-disable-next-line import/first
import { clearWidgets, installWidgets, refreshWidgets } from '..';

const supervisor: Principal = {
  userId: 'u1',
  name: 'Sup',
  email: 'sup@example.com',
  role: 'supervisor',
  organisationId: 'org-1',
  organisationName: 'Acme',
  permissions: ['floor:read'],
  mfaEnabled: false,
  emailVerified: true,
};

const lastSnapshot = () => JSON.parse(mockWrite.mock.calls.at(-1)[0]);

beforeEach(() => {
  mockWrite.mockClear();
  mockGet.mockReset();
  mockGet.mockResolvedValue({
    data: {
      kind: 'queue',
      generated_at: '',
      queue: {
        queue_id: 'q1',
        queue_name: 'Billing',
        waiting: 2,
        oldest_wait_seconds: 40,
        target_wait_seconds: 60,
        service_level: 90,
        breaching: false,
      },
    },
    response: { status: 200 },
  });
});

describe('widget bridge', () => {
  it('writes a snapshot for the signed-in person, at most once a minute', async () => {
    useSession.setState({ status: 'signedIn', preview: false, principal: supervisor });
    await refreshWidgets({ force: true });
    expect(mockGet).toHaveBeenCalledWith('/api/v1/{organisation_id}/mobile/widgets/summary', {
      params: { query: { kind: 'queue', queue_id: undefined } },
    });
    expect(lastSnapshot().widgets.queue.value).toBe('2 waiting');

    await refreshWidgets();
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('keeps the old snapshot when every request fails', async () => {
    useSession.setState({ status: 'signedIn', preview: false, principal: supervisor });
    mockGet.mockRejectedValue(new Error('offline'));
    await refreshWidgets({ force: true });
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it('writes nothing while signed out or in preview', async () => {
    useSession.setState({ status: 'signedOut', preview: false, principal: null });
    await refreshWidgets({ force: true });
    useSession.setState({ status: 'signedIn', preview: true, principal: supervisor });
    await refreshWidgets({ force: true });
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('says "Sign in to Kora" on sign-out and when switching organisation', () => {
    useSession.setState({ status: 'signedIn', preview: false, principal: supervisor });
    installWidgets();
    mockWipeHooks.forEach((hook) => hook());
    expect(lastSnapshot()).toMatchObject({ signedIn: false, widgets: {} });

    mockWrite.mockClear();
    useSession.setState({ principal: { ...supervisor, organisationId: 'org-2' } });
    expect(JSON.parse(mockWrite.mock.calls[0][0])).toMatchObject({ signedIn: false });
  });

  it('clearWidgets replaces the snapshot', () => {
    clearWidgets();
    expect(lastSnapshot().signedIn).toBe(false);
  });
});
