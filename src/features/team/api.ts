import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { useSession } from '@/stores/session';

export type Member = components['schemas']['MembershipOut'];

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

export function useTeam() {
  const org = useOrg();
  return useQuery({
    queryKey: qk.team(org),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/organisations/me/users', {
          // The API's page-size limit; one page covers the team sizes this screen is for.
          params: { query: { page_size: 100 } },
        }),
      ).items,
    enabled: Boolean(org),
  });
}

/** Invite, re-send and suspend; each refreshes the list. The API checks who may do what. */
export function useTeamActions() {
  const org = useOrg();
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: qk.team(org) });

  const invite = useMutation({
    mutationFn: async (body: { email: string; full_name: string; role: string }) =>
      unwrap(await api.POST('/api/v1/{organisation_id}/organisations/me/users/invite', { body })),
    onSuccess: refresh,
  });
  const resend = useMutation({
    mutationFn: async (membershipId: string) =>
      unwrap(
        await api.POST('/api/v1/{organisation_id}/organisations/me/users/{membership_id}/invite/resend', {
          params: { path: { membership_id: membershipId } },
        }),
      ),
    onSuccess: refresh,
  });
  const suspend = useMutation({
    mutationFn: async (membershipId: string) =>
      unwrap(
        await api.PATCH('/api/v1/{organisation_id}/organisations/me/users/{membership_id}/suspend', {
          params: { path: { membership_id: membershipId } },
        }),
      ),
    onSuccess: refresh,
  });
  return { invite, resend, suspend };
}
