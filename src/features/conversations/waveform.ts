/**
 * Bar heights (0.2–1) that look like a waveform. Decorative: the real audio isn't analysed, but the
 * same recording always gets the same shape. Same formula as web's recording-player.tsx.
 */
export function waveformBars(seed: string, count: number): number[] {
  let state = [...seed].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
  return Array.from({ length: count }, (_, index) => {
    state = (state * 1103515245 + 12345) >>> 0;
    const noise = (state % 1000) / 1000;
    const envelope = 0.55 + 0.45 * Math.sin((index / count) * Math.PI * 6);
    return 0.2 + 0.8 * noise * envelope;
  });
}
