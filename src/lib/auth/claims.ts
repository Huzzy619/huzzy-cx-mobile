/**
 * Reads (never verifies) claims from our own access token, for client-side decisions only,
 * e.g. which device session this phone is (`dvc`) so a `session.revoked` frame can be matched.
 */
export function tokenClaims(token: string | null): Record<string, unknown> | null {
  const part = token?.split('.')[1];
  if (!part) return null;
  try {
    const base64 = part
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(part.length / 4) * 4, '=');
    return JSON.parse(globalThis.atob(base64)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function deviceSessionIdOf(token: string | null): string | null {
  const dvc = tokenClaims(token)?.dvc;
  return typeof dvc === 'string' ? dvc : null;
}
