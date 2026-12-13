import { useSyncExternalStore } from 'react';

import { authSession } from '@/lib/auth';

/**
 * The current access token, re-rendering on refresh. The assistant provider reads its headers at render
 * time, not per request, so a rotated token only reaches it through a re-render.
 */
export function useAccessToken(): string | null {
  return useSyncExternalStore(
    (onChange) => authSession.onAccessTokenChange(onChange),
    () => authSession.accessToken,
  );
}
