import { useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { useSession } from '@/stores/session';

/** GET /api/v1/mobile/config (MOB-BE-04, MOB-ARCH-50): flags, kill switches, polling, links. */
export type MobileConfig = components['schemas']['MobileConfigOut'];

export function useMobileConfig() {
  const signedIn = useSession((s) => s.status === 'signedIn' && !s.preview);
  return useQuery({
    queryKey: [...qk.mobileConfig(), signedIn ? 'signed-in' : 'public'],
    queryFn: async () => unwrap(await api.GET('/api/v1/mobile/config')),
    staleTime: 10 * 60_000,
  });
}

/** A feature is on when its flag is true and no kill switch names it. Unknown → `fallback`. */
export function flagEnabled(config: MobileConfig | undefined, name: string, fallback = false): boolean {
  if (!config) return fallback;
  if (config.kill_switches?.includes(name)) return false;
  return config.flags?.[name] ?? fallback;
}

export function useFlag(name: string, fallback = false): boolean {
  return flagEnabled(useMobileConfig().data, name, fallback);
}

/** Polling interval for a surface when live updates are unavailable. */
export function pollingSeconds(config: MobileConfig | undefined, name: string, fallback: number): number {
  return config?.polling_seconds?.[name] ?? fallback;
}
