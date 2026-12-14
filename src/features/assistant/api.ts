import { onlineManager, useQuery } from '@tanstack/react-query';

import { ApiError, api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { queryClient } from '@/lib/query/client';
import { useSession } from '@/stores/session';

export type AssistantThread = components['schemas']['ThreadOut'];
export type ThreadHistory = components['schemas']['ThreadHistoryOut'];
export type Suggestions = components['schemas']['SuggestionsOut'];
export type FeedbackReason = NonNullable<components['schemas']['FeedbackIn']['reason']>;

function organisationId() {
  return useSession.getState().principal?.organisationId ?? '';
}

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

/** Conversations whose name or messages mention `q` (AK11). Online only. */
export function useThreadSearch(q: string) {
  const org = useSession((s) => s.principal?.organisationId ?? '');
  const query = q.trim();
  return useQuery({
    queryKey: qk.assistantThreadSearch(org, query),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/assistant/threads', {
          params: { query: { page_size: 30, q: query } },
        }),
      ).items,
    enabled: Boolean(org && query),
  });
}

/** Messages of a conversation kept on the device for offline reading (ASK-MOB-50). */
export const OFFLINE_MESSAGES = 20;

/** The part of a conversation saved on the device: its latest messages only (ASK-MOB-50, MOB-SEC-40). */
export function offlineCopy(history: ThreadHistory): ThreadHistory {
  return { ...history, messages: history.messages.slice(-OFFLINE_MESSAGES) };
}

/**
 * The conversation from the agent's checkpoint, to seed the agent with. `null` for a conversation that
 * has no run yet: the API creates it on the first message. Offline, the copy saved on the device is
 * returned, so past conversations stay readable (ASK-MOB-50).
 */
export async function fetchThreadHistory(threadId: string): Promise<ThreadHistory | null> {
  const key = qk.assistantThread(organisationId(), threadId);
  if (!onlineManager.isOnline()) return queryClient.getQueryData<ThreadHistory>(key) ?? null;
  try {
    const history = unwrap(
      await api.GET('/api/v1/{organisation_id}/assistant/threads/{thread_id}/messages', {
        params: { path: { thread_id: threadId } },
      }),
    );
    queryClient.setQueryData(key, offlineCopy(history));
    return history;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    const saved = queryClient.getQueryData<ThreadHistory>(key);
    if (saved) return saved;
    throw error;
  }
}

/** The page's suggested questions this user can ask (ASK-UX-16). */
export function useSuggestions(page: string | null) {
  const org = useSession((s) => s.principal?.organisationId ?? '');
  return useQuery({
    queryKey: ['org', org, 'assistant-suggestions', page ?? 'ask'] as const,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/assistant/suggestions', {
          params: { query: { page: page ?? 'ask' } },
        }),
      ),
    enabled: Boolean(org),
    staleTime: 10 * 60_000,
  });
}

/** Rate an answer; a new rating replaces the last (ASK-UX-23). */
export async function rateAnswer(messageId: string, rating: 'up' | 'down', reason?: FeedbackReason) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/assistant/messages/{message_id}/feedback', {
      params: { path: { message_id: messageId } },
      body: { rating, reason: reason ?? null, comment: '' },
    }),
  );
}

export async function changeThread(threadId: string, change: { title?: string; pinned?: boolean }) {
  unwrap(
    await api.PATCH('/api/v1/{organisation_id}/assistant/threads/{thread_id}', {
      params: { path: { thread_id: threadId } },
      body: change,
    }),
  );
  await queryClient.invalidateQueries({ queryKey: qk.assistantThreads(organisationId()) });
}

export async function deleteThread(threadId: string) {
  const result = await api.DELETE('/api/v1/{organisation_id}/assistant/threads/{thread_id}', {
    params: { path: { thread_id: threadId } },
  });
  if (!result.response.ok) unwrap(result);
  queryClient.removeQueries({ queryKey: qk.assistantThread(organisationId(), threadId) });
  await queryClient.invalidateQueries({ queryKey: qk.assistantThreads(organisationId()) });
}
