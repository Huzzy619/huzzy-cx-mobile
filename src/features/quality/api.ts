import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { useSession } from '@/stores/session';

export type Review = components['schemas']['QualityEvaluationOut'];
export type AckDecision = components['schemas']['QualityAckInput']['decision'];
/** `reviewer_notes` items (an untyped list in the API). */
export type ReviewNote = { author_name?: string; body: string; created_at?: string };

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

/** Reviewers see every review; agents see the ones on conversations they handled (the API decides). */
export function useReviews() {
  const org = useOrg();
  return useQuery({
    queryKey: qk.quality(org),
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/{organisation_id}/interactions/quality', { params: { query: { page_size: 50 } } }))
        .items,
    enabled: Boolean(org),
  });
}

export function useReview(id: string) {
  const org = useOrg();
  return useQuery({
    queryKey: qk.qualityItem(org, id),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/interactions/quality/{evaluation_id}', {
          params: { path: { evaluation_id: id } },
        }),
      ),
    enabled: Boolean(org && id),
  });
}

export function useReviewActions(id: string) {
  const org = useOrg();
  const client = useQueryClient();
  const settle = (review: Review) => {
    client.setQueryData(qk.qualityItem(org, id), review);
    void client.invalidateQueries({ queryKey: qk.quality(org), exact: true });
  };
  const acknowledge = useMutation({
    mutationFn: async (body: { decision: AckDecision; note: string }) =>
      unwrap(
        await api.POST('/api/v1/{organisation_id}/interactions/quality/{evaluation_id}/ack', {
          params: { path: { evaluation_id: id } },
          body,
        }),
      ),
    onSuccess: settle,
  });
  const addNote = useMutation({
    mutationFn: async (body: string) =>
      unwrap(
        await api.POST('/api/v1/{organisation_id}/interactions/quality/{evaluation_id}/notes', {
          params: { path: { evaluation_id: id } },
          body: { body },
        }),
      ),
    onSuccess: settle,
  });
  return { acknowledge, addNote };
}
