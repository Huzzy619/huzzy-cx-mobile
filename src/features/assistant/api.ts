import { useQuery } from '@tanstack/react-query';

import { ApiError, api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { useSession } from '@/stores/session';

export type AssistantThread = components['schemas']['ThreadOut'];
export type ThreadHistory = components['schemas']['ThreadHistoryOut'];

/** The signed-in user's Ask Kora conversations, pinned first, then the latest. */
export function useAssistantThreads() {
  const org = useSession((s) => s.principal?.organisationId ?? '');
  return useQuery({
    queryKey: qk.assistantThreads(org),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/assistant/threads', {
          params: { query: { page_size: 30 } },
        }),
      ).items,
    enabled: Boolean(org),
  });
}

/**
 * The conversation from the agent's checkpoint, to seed the agent with. `null` for a conversation that
 * has no run yet: the API creates it on the first message.
 */
export async function fetchThreadHistory(threadId: string): Promise<ThreadHistory | null> {
  try {
    return unwrap(
      await api.GET('/api/v1/{organisation_id}/assistant/threads/{thread_id}/messages', {
        params: { path: { thread_id: threadId } },
      }),
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
