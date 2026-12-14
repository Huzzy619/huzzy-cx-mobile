import { useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { queryClient } from '@/lib/query/client';
import { useSession } from '@/stores/session';

/**
 * Daily AI insights (AK10, ASK-MOB). The server sends only the cards this user's role may see, and a
 * headline built from those cards. Settings stay on the web.
 */
export type Digest = components['schemas']['DailyDigestOut'];
export type InsightItem = components['schemas']['InsightItemOut'];
export type FeedbackReason = components['schemas']['InsightFeedbackIn']['reason'];

export function useDigest(date?: string) {
  const org = useSession((s) => s.principal?.organisationId ?? '');
  return useQuery({
    queryKey: qk.insights(org, date),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/assistant/insights/daily', {
          params: { query: date ? { date } : {} },
        }),
      ),
    enabled: Boolean(org),
  });
}

export async function sendFeedback(itemId: string, useful: boolean, reason: FeedbackReason = '') {
  const result = unwrap(
    await api.POST('/api/v1/{organisation_id}/assistant/insights/items/{item_id}/feedback', {
      params: { path: { item_id: itemId } },
      body: { useful, reason },
    }),
  );
  const org = useSession.getState().principal?.organisationId ?? '';
  await queryClient.invalidateQueries({ queryKey: ['org', org, 'insights'] });
  return result;
}
