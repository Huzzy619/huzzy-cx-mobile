import { useMutation, useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { usePollInterval } from '@/lib/data-saver';
import { useRealtimeState } from '@/lib/realtime';
import { refreshWidgets } from '@/lib/widgets';
import { useSession } from '@/stores/session';

export type Floor = components['schemas']['FloorOut'];
/** The live `queue.metrics` frame: the floor without people. */
export type FloorMetrics = Omit<Floor, 'people'>;
export type FloorQueue = components['schemas']['FloorQueueOut'];
export type FloorLive = components['schemas']['FloorLiveOut'];
export type FloorPerson = components['schemas']['FloorPersonOut'];

/** Without the live socket the floor polls every 15 s, and says how fresh it is (M09 gate). */
export const FALLBACK_POLL_MS = 15_000;

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

export function useFloor() {
  const org = useOrg();
  const live = useRealtimeState((s) => s.state === 'live');
  const refetchInterval = usePollInterval(live ? false : FALLBACK_POLL_MS);
  return useQuery({
    queryKey: qk.floor(org),
    queryFn: async () => {
      const floor = unwrap(await api.GET('/api/v1/{organisation_id}/workspace/floor'));
      // Floor refreshed: the widgets follow (at most once a minute, M12).
      void refreshWidgets().catch(() => undefined);
      return floor;
    },
    enabled: Boolean(org),
    // Frames keep it current while the socket is live; otherwise poll.
    refetchInterval,
  });
}

/** A WhatsApp (or other digital) conversation becomes the supervisor's own. */
export function useTakeOver() {
  return useMutation({
    mutationFn: async (interactionId: string) =>
      unwrap(
        await api.POST('/api/v1/{organisation_id}/interactions/{interaction_id}/takeover', {
          params: { path: { interaction_id: interactionId } },
        }),
      ),
  });
}
