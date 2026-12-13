/** Notification buttons that do their work without opening the app. */
import { idempotencyHeaders } from '@/api/idempotency';
import { api, ensureBackgroundSession } from '@/lib/auth';

import { backgroundAction, NOTIFICATION_REJECT_REASON, type BackgroundAction, type PushData } from './model';

async function acknowledge(data: PushData): Promise<boolean> {
  if (!data.org || !data.inboxId) return false;
  if (!(await ensureBackgroundSession(data.org))) return false;
  const { error } = await api.POST('/api/v1/{organisation_id}/notifications/{item_id}/read', {
    params: { path: { item_id: data.inboxId } },
  });
  return !error;
}

/** Decline from the notification, without opening the app. Same idempotency rules as in-app. */
async function declineFromPush(data: PushData): Promise<boolean> {
  if (!data.org || !data.assignmentId) return false;
  if (!(await ensureBackgroundSession(data.org))) return false;
  const result = await api.POST('/api/v1/{organisation_id}/workspace/offers/{assignment_id}/reject', {
    params: { path: { assignment_id: data.assignmentId } },
    body: { reason: '' },
    headers: idempotencyHeaders({ push: data.assignmentId }),
  });
  // 409/404: already taken or expired — nothing left to decline.
  const status: number = result.response.status;
  return !result.error || status === 409 || status === 404;
}

/**
 * Reject an approval from the notification (M10). The OS runs this only on an unlocked phone,
 * which is the proof: the server gives a reject-only step-up token for it, never an approve one.
 */
async function rejectApprovalFromPush(data: PushData): Promise<boolean> {
  if (!data.org || !data.requestId) return false;
  if (!(await ensureBackgroundSession(data.org))) return false;
  const stepUp = await api.POST('/api/v1/auth/step-up', {
    body: { method: 'device_unlock', scope: 'approval.reject' },
  });
  if (!stepUp.data) return false;
  const result = await api.POST('/api/v1/{organisation_id}/actions/{request_id}/reject', {
    params: { path: { request_id: data.requestId } },
    body: { reason: NOTIFICATION_REJECT_REASON, from_notification: true },
    headers: {
      'X-Kora-Step-Up': stepUp.data.step_up_token,
      ...idempotencyHeaders({ push: data.requestId, decision: 'reject' }),
    },
  });
  return !result.error;
}

const HANDLERS: Record<BackgroundAction, (data: PushData) => Promise<boolean>> = {
  acknowledge,
  decline: declineFromPush,
  rejectApproval: rejectApprovalFromPush,
};

/**
 * Runs the button's work, resolving false if it failed. Null when the action isn't a background
 * one, so it should open the app instead.
 */
export function runBackgroundAction(data: PushData, actionId: string): Promise<boolean> | null {
  const action = backgroundAction(data, actionId);
  return action ? HANDLERS[action](data) : null;
}
