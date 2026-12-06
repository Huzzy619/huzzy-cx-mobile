import { usePreferences } from '@/stores/preferences';

/**
 * Data saver (MOB-SCOPE-10), switched on in Settings.
 *
 * - Polling waits three times longer. Live frames still arrive as usual.
 * - Call audio is capped lower and sent without redundant copies.
 * - Thread attachments never load by themselves (they open only on tap, always).
 * - Screens say "Data saver on" under the header.
 *
 * Offers are not slowed: a missed offer costs more than the data.
 */
export const DATA_SAVER_POLL_FACTOR = 3;

/** Opus bitrate caps for the agent's microphone, bits per second. */
export const CALL_AUDIO_BITRATE = { normal: 32_000, dataSaver: 16_000 } as const;

/** LiveKit publish settings for the microphone. RED sends each packet twice, so data saver drops it. */
export function callAudioPublishing(dataSaver: boolean) {
  return {
    dtx: true,
    red: !dataSaver,
    audioPreset: { maxBitrate: dataSaver ? CALL_AUDIO_BITRATE.dataSaver : CALL_AUDIO_BITRATE.normal },
  };
}

export function pollEvery(ms: number | false, dataSaver: boolean): number | false {
  if (ms === false) return false;
  return dataSaver ? ms * DATA_SAVER_POLL_FACTOR : ms;
}

export function useDataSaver(): boolean {
  return usePreferences((p) => p.dataSaver);
}

/** A query's `refetchInterval`, stretched while data saver is on. */
export function usePollInterval(ms: number | false): number | false {
  return pollEvery(ms, useDataSaver());
}

/** For code outside React (calling). */
export function isDataSaverOn(): boolean {
  return usePreferences.getState().dataSaver;
}
