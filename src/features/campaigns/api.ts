import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { useSession } from '@/stores/session';

export type Campaign = components['schemas']['CampaignRead'];

/** A row of `/campaigns/board` (untyped dict in the API): status plus progress columns. */
export type BoardRow = {
  id: string;
  name: string;
  status: string;
  agent_name: string;
  agent_version: number | null;
  audience_size: number;
  dialled: number;
  reached: number;
  completed: number;
  failed: number;
  scheduled_start: string | null;
};

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

/** The campaign board, newest first; `campaign.updated` frames refresh it (M03). */
export function useCampaigns() {
  const org = useOrg();
  return useQuery({
    queryKey: qk.campaigns(org),
    queryFn: async () => {
      const board = unwrap(
        await api.GET('/api/v1/{organisation_id}/campaigns/board', { params: { query: { page_size: 100 } } }),
      ) as unknown as { items: BoardRow[] };
      return board.items;
    },
    enabled: Boolean(org),
  });
}

export function useCampaign(id: string) {
  const org = useOrg();
  return useQuery({
    queryKey: qk.campaign(org, id),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/campaigns/{campaign_id}', {
          params: { path: { campaign_id: id } },
        }),
      ),
    enabled: Boolean(org && id),
  });
}

/** Pause and resume are the only campaign changes on the phone; the API checks `campaigns:run`. */
export function useCampaignRun(id: string) {
  const org = useOrg();
  const client = useQueryClient();
  const settle = (campaign: Campaign) => {
    client.setQueryData(qk.campaign(org, id), campaign);
    void client.invalidateQueries({ queryKey: qk.campaigns(org), exact: true });
  };
  const pause = useMutation({
    mutationFn: async (reason: string) =>
      unwrap(
        await api.POST('/api/v1/{organisation_id}/campaigns/{campaign_id}/pause', {
          params: { path: { campaign_id: id } },
          body: { reason },
        }),
      ),
    onSuccess: settle,
  });
  const resume = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/v1/{organisation_id}/campaigns/{campaign_id}/resume', {
          params: { path: { campaign_id: id } },
        }),
      ),
    onSuccess: settle,
  });
  return { pause, resume };
}
