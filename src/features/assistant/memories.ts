import { useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { queryClient } from '@/lib/query/client';
import { useSession } from '@/stores/session';

/**
 * What Ask Kora remembers about this user (AK11, ASK-UX-24). Private to them; saved only when they asked
 * or said yes. Online only: memories aren't kept on the device.
 */
export type Memory = components['schemas']['MemoryOut'];

function organisationId() {
  return useSession.getState().principal?.organisationId ?? '';
}

export function useMemories() {
  const org = useSession((s) => s.principal?.organisationId ?? '');
  return useQuery({
    queryKey: qk.assistantMemories(org),
    queryFn: async () => unwrap(await api.GET('/api/v1/{organisation_id}/assistant/memories')).items,
    enabled: Boolean(org),
  });
}

async function refresh() {
  await queryClient.invalidateQueries({ queryKey: qk.assistantMemories(organisationId()) });
}

export async function updateMemory(id: string, change: { text?: string; renew?: boolean }) {
  const memory = unwrap(
    await api.PATCH('/api/v1/{organisation_id}/assistant/memories/{memory_id}', {
      params: { path: { memory_id: id } },
      body: { text: change.text ?? null, renew: change.renew ?? false },
    }),
  );
  await refresh();
  return memory;
}

export async function deleteMemory(id: string) {
  const result = await api.DELETE('/api/v1/{organisation_id}/assistant/memories/{memory_id}', {
    params: { path: { memory_id: id } },
  });
  if (!result.response.ok) unwrap(result);
  await refresh();
}
