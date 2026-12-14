import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { fetchThreadHistory } from '../api';
import { useAccessToken } from '../useAccessToken';
import { useThreadHistory, type ThreadAgent } from '../useThreadHistory';

const mockTokenListeners = new Set<(token: string | null) => void>();
let mockToken: string | null = 'token-1';

jest.mock('@/lib/auth', () => ({
  authSession: {
    get accessToken() {
      return mockToken;
    },
    onAccessTokenChange: (listener: (token: string | null) => void) => {
      mockTokenListeners.add(listener);
      return () => mockTokenListeners.delete(listener);
    },
  },
}));

jest.mock('../api', () => ({ fetchThreadHistory: jest.fn() }));

function rotateToken(token: string) {
  mockToken = token;
  mockTokenListeners.forEach((listener) => listener(token));
}

function fakeAgent(): ThreadAgent & { setMessages: jest.Mock } {
  return { threadId: '', isRunning: false, setMessages: jest.fn() };
}

const history = {
  messages: [{ id: 'm1', role: 'user', content: 'hi' }],
  interrupt: null,
  contexts: {},
  provenance: {},
};

describe('useAccessToken', () => {
  it('re-renders with the refreshed token, so the runtime headers carry it', async () => {
    const { result } = await renderHook(() => useAccessToken());
    expect(result.current).toBe('token-1');

    await act(async () => rotateToken('token-2'));

    expect(result.current).toBe('token-2');
  });
});

describe('useThreadHistory', () => {
  let appStateListener: ((state: AppStateStatus) => void) | undefined;

  beforeEach(() => {
    jest.mocked(fetchThreadHistory).mockReset();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      appStateListener = listener as (state: AppStateStatus) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
  });

  it('points the agent at the thread and seeds it with the history', async () => {
    jest.mocked(fetchThreadHistory).mockResolvedValue(history);
    const agent = fakeAgent();

    await renderHook(() => useThreadHistory(agent, 'thread-a'));

    expect(agent.threadId).toBe('thread-a');
    await waitFor(() => expect(agent.setMessages).toHaveBeenCalledWith(history.messages));
  });

  it('leaves a new conversation empty', async () => {
    jest.mocked(fetchThreadHistory).mockResolvedValue(null);
    const agent = fakeAgent();

    await renderHook(() => useThreadHistory(agent, 'thread-new'));

    await waitFor(() => expect(fetchThreadHistory).toHaveBeenCalledWith('thread-new'));
    expect(agent.setMessages).not.toHaveBeenCalled();
  });

  it('clears the agent on a switch and loads the other thread', async () => {
    jest.mocked(fetchThreadHistory).mockResolvedValue(history);
    const agent = fakeAgent();
    const { rerender } = await renderHook(({ id }: { id: string }) => useThreadHistory(agent, id), {
      initialProps: { id: 'thread-a' },
    });
    await waitFor(() => expect(agent.setMessages).toHaveBeenCalledTimes(1));

    await rerender({ id: 'thread-b' });

    expect(agent.setMessages).toHaveBeenNthCalledWith(2, []);
    expect(agent.threadId).toBe('thread-b');
    await waitFor(() => expect(fetchThreadHistory).toHaveBeenLastCalledWith('thread-b'));
  });

  it('reloads on return to the foreground, but never over a running answer', async () => {
    jest.mocked(fetchThreadHistory).mockResolvedValue(history);
    const agent = fakeAgent();
    await renderHook(() => useThreadHistory(agent, 'thread-a'));
    await waitFor(() => expect(agent.setMessages).toHaveBeenCalledTimes(1));

    await act(async () => appStateListener?.('active'));
    await waitFor(() => expect(agent.setMessages).toHaveBeenCalledTimes(2));

    agent.isRunning = true;
    await act(async () => appStateListener?.('active'));

    expect(fetchThreadHistory).toHaveBeenCalledTimes(3);
    expect(agent.setMessages).toHaveBeenCalledTimes(2);
  });
});
