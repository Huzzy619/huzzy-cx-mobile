/**
 * Ported from huzzy-cx/src/lib/call-quality.ts @ 8429c77 — the pure thresholds and labels only.
 * The LiveKit stats sampler is platform-specific and is rebuilt on @livekit/react-native in M07.
 */
export type CallQuality = {
  /** Fraction 0–1 of packets lost in the last window; null until measured. */
  loss: number | null;
  /** Round-trip time in ms; null until measured. */
  rttMs: number | null;
};

/** Past either threshold the call screen shows the degraded state (PRIN-20, MOB-SCR-12). */
export const LOSS_THRESHOLD = 0.05;
export const RTT_THRESHOLD_MS = 400;

export function isDegraded(quality: CallQuality): boolean {
  return (quality.loss ?? 0) >= LOSS_THRESHOLD || (quality.rttMs ?? 0) >= RTT_THRESHOLD_MS;
}

export function qualityLabel(quality: CallQuality): string {
  if (quality.loss === null && quality.rttMs === null) return 'Measuring audio…';
  const parts: string[] = [];
  if (quality.loss !== null) parts.push(`${Math.round(quality.loss * 100)}% loss`);
  if (quality.rttMs !== null) parts.push(`${Math.round(quality.rttMs)} ms`);
  return `${isDegraded(quality) ? 'Poor audio' : 'Good audio'} · ${parts.join(' · ')}`;
}
