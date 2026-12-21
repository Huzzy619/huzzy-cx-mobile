/**
 * A voice session can run for half an hour, longer than an access token lives
 * (AK20). The token is refreshed a little before it runs out, and voice ends
 * at once when the user signs out or the session is revoked.
 */

/** Seconds until a JWT expires, or null when it carries no expiry. */
export function secondsLeft(token: string | null, nowMs: number): number | null {
  if (!token) return null;
  try {
    const body = token.split('.')[1];
    if (!body) return null;
    const json = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
    const { exp } = JSON.parse(json) as { exp?: number };
    return typeof exp === 'number' ? exp - nowMs / 1000 : null;
  } catch {
    return null;
  }
}

/** Refresh when under two minutes are left. A token with no expiry is left alone. */
export function needsRefresh(token: string | null, nowMs: number, margin = 120) {
  const left = secondsLeft(token, nowMs);
  return left !== null && left < margin;
}

type Deps = {
  getToken: () => string | null;
  refresh: () => Promise<unknown>;
  /** Called with the new token on every change, including sign-out (null). */
  onTokenChange: (listener: (token: string | null) => void) => () => void;
  /** The session is over: the user signed out or the session was revoked. */
  onSignedOut: () => void;
  now?: () => number;
  everyMs?: number;
};

/** Returns a function that stops it. */
export function keepSignedIn(deps: Deps) {
  const now = deps.now ?? Date.now;
  const timer = setInterval(() => {
    if (needsRefresh(deps.getToken(), now())) void deps.refresh();
  }, deps.everyMs ?? 60_000);
  const stopWatching = deps.onTokenChange((token) => {
    if (token === null) deps.onSignedOut();
  });
  return () => {
    clearInterval(timer);
    stopWatching();
  };
}
