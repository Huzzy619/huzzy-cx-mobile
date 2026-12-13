import { act, renderHook } from '@testing-library/react-native';
import { useAudioPlayer } from 'expo-audio';

import { playbackUrl, type Recording } from '../api';
import { useActiveTurn, useRecordingPlayback } from '../playback';

jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  playbackUrl: jest.fn(async () => ({ url: 'https://storage.example/r1.ogg' })),
}));

type Listener = (status: { isLoaded: boolean; currentTime: number }) => void;

/** A stable fake player that lets the test send status updates. */
function fakePlayer() {
  const listeners: Listener[] = [];
  const player = {
    playing: false,
    currentTime: 30,
    duration: 120,
    play: jest.fn(),
    pause: jest.fn(),
    replace: jest.fn(),
    seekTo: jest.fn(async () => undefined),
    setPlaybackRate: jest.fn(),
    addListener: jest.fn((_event: string, listener: Listener) => {
      listeners.push(listener);
      return { remove: jest.fn() };
    }),
    emit: (status: { isLoaded: boolean; currentTime: number }) => listeners.forEach((listener) => listener(status)),
  };
  jest.mocked(useAudioPlayer).mockReturnValue(player as unknown as ReturnType<typeof useAudioPlayer>);
  return player;
}

const recording = { id: 'r1', status: 'available', storage_kind: 'object_storage' } as Recording;

describe('useRecordingPlayback', () => {
  it('a seek before loading fetches the signed URL, plays, then seeks once loaded', async () => {
    const player = fakePlayer();
    const { result } = await renderHook(() => useRecordingPlayback('i1', recording));

    await act(() => result.current.playFrom(42));
    expect(playbackUrl).toHaveBeenCalledWith('i1', 'r1');
    expect(player.replace).toHaveBeenCalledWith({ uri: 'https://storage.example/r1.ogg' });
    expect(player.play).toHaveBeenCalled();
    expect(player.seekTo).not.toHaveBeenCalled();

    await act(async () => player.emit({ isLoaded: true, currentTime: 0 }));
    expect(player.seekTo).toHaveBeenCalledWith(42);
    expect(result.current.loaded).toBe(true);
  });

  it('skips within the recording and cycles speed', async () => {
    const player = fakePlayer();
    const { result } = await renderHook(() => useRecordingPlayback('i1', recording));
    await act(() => result.current.toggle());

    await act(async () => result.current.skip(-60));
    expect(player.seekTo).toHaveBeenLastCalledWith(0);
    await act(async () => result.current.skip(100));
    expect(player.seekTo).toHaveBeenLastCalledWith(120);

    await act(async () => result.current.cycleRate());
    expect(result.current.rate).toBe(1.25);
    expect(player.setPlaybackRate).toHaveBeenLastCalledWith(1.25);
  });

  it('says so when the recording cannot be loaded', async () => {
    fakePlayer();
    jest.mocked(playbackUrl).mockRejectedValueOnce(new Error('Link expired'));
    const { result } = await renderHook(() => useRecordingPlayback('i1', recording));
    await act(() => result.current.toggle());
    expect(result.current.error).toBe('Link expired');
    expect(result.current.loaded).toBe(false);
  });
});

describe('useActiveTurn', () => {
  it('follows the playing turn', async () => {
    const player = fakePlayer();
    const turns = [
      { speaker: 'ai' as const, text: 'a', atSeconds: 1 },
      { speaker: 'customer' as const, text: 'b', atSeconds: 8 },
    ];
    const { result } = await renderHook(() =>
      useActiveTurn(player as unknown as ReturnType<typeof useAudioPlayer>, turns),
    );
    expect(result.current).toBe(-1);
    await act(async () => player.emit({ isLoaded: true, currentTime: 9 }));
    expect(result.current).toBe(1);
  });
});
