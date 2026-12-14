import { useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { queryClient } from '@/lib/query/client';
import { useSession } from '@/stores/session';

import { KORA_CATALOG_ID } from './catalog/schema';

/**
 * Answers saved to Reports from Ask Kora (AK09, ASK-UX-25). The server keeps how the answer's tables and
 * charts were made, not their data: opening one runs it again as this user, with fresh numbers.
 */
export type SavedAnswer = components['schemas']['SavedAnswerOut'];
export type OpenedAnswer = components['schemas']['SavedAnswerRunOut'];

function organisationId() {
  return useSession.getState().principal?.organisationId ?? '';
}

export function useSavedAnswers() {
  const org = useSession((s) => s.principal?.organisationId ?? '');
  return useQuery({
    queryKey: qk.savedAnswers(org),
    queryFn: async () => unwrap(await api.GET('/api/v1/{organisation_id}/assistant/saved-answers')).items,
    enabled: Boolean(org),
  });
}

export async function saveAnswer(messageId: string, visibility: 'private' | 'organisation') {
  const saved = unwrap(
    await api.POST('/api/v1/{organisation_id}/assistant/saved-answers', {
      body: { message_id: messageId, title: '', visibility },
    }),
  );
  await queryClient.invalidateQueries({ queryKey: qk.savedAnswers(organisationId()) });
  return saved;
}

export async function openSavedAnswer(id: string): Promise<OpenedAnswer> {
  return unwrap(
    await api.GET('/api/v1/{organisation_id}/assistant/saved-answers/{saved_id}', {
      params: { path: { saved_id: id } },
    }),
  );
}

export async function deleteSavedAnswer(id: string) {
  const result = await api.DELETE('/api/v1/{organisation_id}/assistant/saved-answers/{saved_id}', {
    params: { path: { saved_id: id } },
  });
  if (!result.response.ok) unwrap(result);
  await queryClient.invalidateQueries({ queryKey: qk.savedAnswers(organisationId()) });
}

type Operation = { createSurface?: { surfaceId?: string; catalogId?: string } } & Record<string, unknown>;

/** The activity message a surface arrives as in a thread, so the chat's renderer draws a saved answer. */
export function surfaceMessage(operations: Operation[]) {
  const created = operations[0]?.createSurface;
  const surfaceId = created?.surfaceId ?? 'saved';
  return {
    id: `genui:${surfaceId}`,
    role: 'activity' as const,
    activityType: 'generative-ui-surface',
    content: {
      surfaceId,
      target: 'chat',
      catalogId: created?.catalogId ?? KORA_CATALOG_ID,
      operations,
      status: 'ready',
    },
  };
}
