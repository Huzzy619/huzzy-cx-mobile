import { QueryClient } from '@tanstack/react-query';

import { ApiError } from '@/api/errors';
import { onSignOutWipe } from '@/lib/auth';

/**
 * Server state (MOB-ARCH-10/11). Defaults: 30s stale, 24h gc, two retries for transient failures only.
 * Persistence (allow-listed, encrypted) and frame-driven invalidation arrive in M03.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 24 * 60 * 60_000,
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
    mutations: { retry: false },
  },
});

onSignOutWipe(() => queryClient.clear());
