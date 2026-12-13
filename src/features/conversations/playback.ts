import { setAudioModeAsync, useAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';

import { haptic } from '@/lib/haptics';

import { playbackUrl, type Recording, type Turn } from './api';
import { activeTurnIndex } from './transcript';

export const PLAYBACK_RATES = [1, 1.25, 1.5, 2] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

/** How far the skip buttons and the accessibility actions jump. */
export const SKIP_SECONDS = 10;

export type Playback = ReturnType<typeof useRecordingPlayback>;

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'The recording could not be loaded.';
}

/**
 * One audio player for the whole replay screen, so the full player, the mini player and the
 * transcript's tap-to-seek all drive the same audio. MOB-CMP-24: the recording streams from a
 * short-lived signed URL fetched on first play; it is never downloaded or cached, and stops when
 * the screen closes (no background audio in v1).
 */
export function useRecordingPlayback(interactionId: string, recording: Recording | undefined) {
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rate, setRate] = useState<PlaybackRate>(1);
  // A seek asked for before the audio finished loading; applied once it has.
  const pendingSeek = useRef<number | null>(null);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (!status.isLoaded || pendingSeek.current == null) return;
      void player.seekTo(pendingSeek.current);
      pendingSeek.current = null;
    });
    return () => subscription.remove();
  }, [player]);

  async function load(): Promise<boolean> {
    if (loaded) return true;
    if (!recording) return false;
    setLoading(true);
    setError(null);
    try {
      const { url } = await playbackUrl(interactionId, recording.id);
      player.replace({ uri: url });
      setLoaded(true);
      return true;
    } catch (caught) {
      setError(errorText(caught));
      return false;
    } finally {
      setLoading(false);
    }
  }

  function play() {
    player.play();
    player.setPlaybackRate(rate); // re-applied: starting playback can reset the rate on iOS
  }

  async function toggle() {
    haptic.selection();
    if (player.playing) {
      player.pause();
      return;
    }
    if (await load()) play();
  }

  /** Tap-to-seek from the transcript or the waveform: loads the audio first if needed. */
  async function playFrom(seconds: number) {
    const target = Math.max(0, seconds);
    if (loaded) {
      void player.seekTo(target);
    } else {
      pendingSeek.current = target;
      if (!(await load())) return;
    }
    play();
  }

  function skip(deltaSeconds: number) {
    if (!loaded) return;
    const duration = player.duration || Infinity;
    void player.seekTo(Math.min(duration, Math.max(0, player.currentTime + deltaSeconds)));
  }

  function cycleRate() {
    const next = PLAYBACK_RATES[(PLAYBACK_RATES.indexOf(rate) + 1) % PLAYBACK_RATES.length];
    setRate(next);
    player.setPlaybackRate(next);
  }

  return { player, recording, loaded, loading, error, rate, toggle, playFrom, skip, cycleRate };
}

/**
 * The index of the transcript turn being heard. Listens to the player directly so the screen
 * re-renders only when the playing turn changes, not on every position update.
 */
export function useActiveTurn(player: AudioPlayer, turns: Turn[]): number {
  const [active, setActive] = useState(-1);
  useEffect(() => {
    const subscription = player.addListener('playbackStatusUpdate', (status) =>
      setActive(activeTurnIndex(turns, status.currentTime)),
    );
    return () => subscription.remove();
  }, [player, turns]);
  return active;
}
