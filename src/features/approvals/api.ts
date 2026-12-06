import { useQuery } from '@tanstack/react-query';

import { api, ApiError, unwrap } from '@/api';
import { idempotencyHeaders } from '@/api/idempotency';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { usePollInterval } from '@/lib/data-saver';
import { useRealtimeState } from '@/lib/realtime';
import { useSession } from '@/stores/session';

export type ApprovalSummary = components['schemas']['ApprovalSummaryOut'];
export type ApprovalDetail = components['schemas']['ApprovalDetailOut'];
export type Decision = components['schemas']['DecisionOut'];
export type StepUpMethod = components['schemas']['StepUpIn']['method'];
export type StepUpScope = NonNullable<components['schemas']['StepUpIn']['scope']>;
export type Verb = 'approve' | 'reject';

/** Without the live socket the list polls; approvals are rarely more than a few a minute. */
const FALLBACK_POLL_MS = 30_000;

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

/** Approvers are people whose role may decide. */
export function useCanDecide() {
  return useSession((s) => Boolean(s.principal?.permissions?.includes('approvals:decide')));
}

export function useApprovals(filter: 'pending' | 'decided', options: { enabled?: boolean } = {}) {
  const org = useOrg();
  const live = useRealtimeState((s) => s.state === 'live');
  const refetchInterval = usePollInterval(live ? false : FALLBACK_POLL_MS);
  return useQuery({
    queryKey: qk.approvals(org, filter),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/actions', {
          params: { query: { status: filter, page_size: 50 } },
        }),
      ).items,
    enabled: Boolean(org) && options.enabled !== false,
    refetchInterval,
  });
}

export function useApproval(id: string) {
  const org = useOrg();
  return useQuery({
    queryKey: qk.approval(org, id),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/actions/{request_id}', {
          params: { path: { request_id: id } },
        }),
      ),
    enabled: Boolean(org && id),
  });
}

/** A single-use token for one decision on this phone (M10). */
export async function issueStepUp(method: StepUpMethod, scope: StepUpScope): Promise<string> {
  const result = unwrap(await api.POST('/api/v1/auth/step-up', { body: { method, scope } }));
  return result.step_up_token;
}

export type DecideResult = { ok: true } | { ok: false; stepUpRequired: boolean; message: string };

/** Approve or reject with a step-up token. A network retry with the same token replays, never decides twice. */
export async function decide(
  id: string,
  verb: Verb,
  stepUpToken: string,
  body: { reason?: string; from_notification?: boolean } = {},
): Promise<DecideResult> {
  const path =
    verb === 'approve'
      ? '/api/v1/{organisation_id}/actions/{request_id}/approve'
      : '/api/v1/{organisation_id}/actions/{request_id}/reject';
  try {
    unwrap(
      await api.POST(path, {
        params: { path: { request_id: id } },
        body: { reason: body.reason ?? '', from_notification: body.from_notification ?? false },
        // Keyed on the token too: a retry after a fresh step-up must not replay the refusal.
        headers: { 'X-Kora-Step-Up': stepUpToken, ...idempotencyHeaders({ id, verb, stepUpToken }) },
      }),
    );
    return { ok: true };
  } catch (error) {
    const code = error instanceof ApiError ? (error.body as { code?: string } | null)?.code : undefined;
    return {
      ok: false,
      stepUpRequired: code === 'step_up_required',
      message: error instanceof Error ? error.message : 'The decision was not recorded.',
    };
  }
}
