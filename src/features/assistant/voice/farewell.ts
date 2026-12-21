/**
 * Ending voice mode on request ("that's all, goodbye"): Kora says a short
 * goodbye, and only once it has finished speaking does the session close.
 */

const POLL_MS = 100;
/** Kora may take a moment to start its goodbye. */
const START_WITHIN_MS = 3_000;
/** Quiet this long counts as "finished speaking". */
const QUIET_FOR_MS = 700;
/** Never hold the session open longer than this for a goodbye. */
export const FAREWELL_LIMIT_MS = 15_000;

/** Resolves once Kora's goodbye is spoken (or clearly isn't coming). */
export function untilFarewellSpoken(
  isSpeaking: () => boolean,
  now: () => number = Date.now,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<void> {
  const begun = now();
  const run = async () => {
    let started = false;
    let quietSince = begun;
    while (now() - begun < FAREWELL_LIMIT_MS) {
      if (isSpeaking()) {
        started = true;
        quietSince = now();
      } else if (started && now() - quietSince >= QUIET_FOR_MS) {
        return;
      } else if (!started && now() - begun >= START_WITHIN_MS) {
        return;
      }
      await wait(POLL_MS);
    }
  };
  return run();
}
