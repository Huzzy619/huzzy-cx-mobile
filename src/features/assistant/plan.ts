/**
 * Ask Kora plans (AK07). Mirrors huzzy-cx/src/features/assistant/plans.ts: the plan shape the API and
 * the `assistant.plan.updated` frame share, a store of the plans this app has seen, and the plan's
 * REST calls. Approve and reject answer the thread's pause (`useInterrupt`); editing and stopping are
 * plain requests.
 */
import { useEffect } from 'react';
import { create } from 'zustand';

import { api, unwrap } from '@/api';
import type { components } from '@/api/schema';
import { haptic } from '@/lib/haptics';
import { realtime } from '@/lib/realtime';
import { toast } from '@/ui/Toast';

import { track } from './track';

export type Plan = components['schemas']['PlanOut'];
export type PlanStep = components['schemas']['PlanStepOut'];
export type PlanField = components['schemas']['PlanFieldOut'];

export type PlanInterrupt = {
  kind: 'plan';
  plan_id: string;
  revision: number;
  title: string;
  plan?: Plan;
  error?: string;
};

export type PlanDecision = {
  decision: 'approve' | 'reject';
  plan_id: string;
  revision: number;
};

export const PLAN_STATUS_LABEL: Record<string, string> = {
  awaiting_user: 'Draft',
  awaiting_approval: 'Waiting for approval',
  running: 'Running',
  succeeded: 'Done',
  partially_succeeded: 'Partly done',
  failed: 'Failed',
  rejected: 'Rejected',
  cancelled: 'Stopped',
  undone: 'Undone',
};

export const STEP_STATUS_TEXT: Record<string, string> = {
  pending: 'Waiting',
  running: 'Running',
  succeeded: 'Done',
  failed: 'Failed',
  skipped: 'Skipped',
  cancelled: 'Stopped',
  unknown: 'Not sure if this happened, checking…',
  awaiting_approval: 'Waiting for approval',
};

/** Risk in plain words (ASK-PLAN-UX-15); low risk says nothing. */
export const RISK_TEXT: Record<string, string> = {
  medium: 'Affects customers',
  high: "Needs someone else's approval",
};

const ROLE_WORDS: Record<string, string> = {
  owner: 'an owner',
  admin: 'an admin',
  supervisor: 'a supervisor',
  finance: 'finance',
  qa: 'QA',
};

export function waitingText(step: PlanStep): string {
  const roles = (step.waiting_for ?? []).map((role) => ROLE_WORDS[role] ?? role);
  return roles.length ? `Waiting for approval from ${roles.join(' and ')}` : 'Waiting for approval';
}

/** Undo and retry plans that follow this one, oldest first. */
export function followUpsOf(plans: Record<string, Plan>, planId: string): Plan[] {
  return Object.values(plans)
    .filter((plan) => plan.source_plan_id === planId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export const SETTLED = new Set(['succeeded', 'partially_succeeded', 'failed', 'rejected', 'cancelled', 'undone']);

/** The adapter sends the interrupt value as a JSON string. */
export function readPlanInterrupt(value: unknown): PlanInterrupt | null {
  const parsed = typeof value === 'string' ? safeParse(value) : value;
  if (!parsed || typeof parsed !== 'object') return null;
  const plan = parsed as Partial<PlanInterrupt>;
  return plan.kind === 'plan' && typeof plan.plan_id === 'string' ? (plan as PlanInterrupt) : null;
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

type PlanStore = { plans: Record<string, Plan>; put: (plan: Plan) => void };

export const usePlanStore = create<PlanStore>((set) => ({
  plans: {},
  put: (plan) =>
    set((state) => {
      const known = state.plans[plan.id];
      // A late frame must not undo a newer one.
      if (known && known.revision > plan.revision) return state;
      return { plans: { ...state.plans, [plan.id]: plan } };
    }),
}));

function isPlan(value: unknown): value is Plan {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as Plan).id === 'string' &&
    Array.isArray((value as Plan).steps)
  );
}

/** What to tell the user when a plan settles, or null (ASK-PLAN-UX-22). */
export function settledNotice(before: Plan | undefined, after: Plan): { ok: boolean; message: string } | null {
  if (!before || SETTLED.has(before.status) || !SETTLED.has(after.status) || after.status === 'rejected') return null;
  const done = after.steps.filter((step) => step.status === 'succeeded').length;
  const ran = after.steps.filter((step) => step.included).length;
  return { ok: after.status === 'succeeded', message: `${after.title}: ${done} of ${ran} steps done.` };
}

/** Keep the store current from the socket; a settled plan says so with a toast and haptic. */
export function usePlanFrames() {
  useEffect(
    () =>
      realtime.subscribe('assistant.plan.updated', (frame) => {
        const plan = frame.payload;
        if (!isPlan(plan)) return;
        const before = usePlanStore.getState().plans[plan.id];
        usePlanStore.getState().put(plan);
        const notice = settledNotice(before, plan);
        if (!notice) return;
        track('assistant_plan_settled', { status: plan.status });
        if (notice.ok) void haptic.arrival();
        else void haptic.warning();
        toast({ kind: notice.ok ? 'success' : 'error', message: notice.message });
      }),
    [],
  );
}

export async function loadPlan(planId: string): Promise<Plan> {
  const plan = unwrap(
    await api.GET('/api/v1/{organisation_id}/assistant/plans/{plan_id}', { params: { path: { plan_id: planId } } }),
  );
  usePlanStore.getState().put(plan);
  return plan;
}

export async function loadPlans(threadId?: string): Promise<Plan[]> {
  const page = unwrap(
    await api.GET('/api/v1/{organisation_id}/assistant/plans', {
      params: { query: threadId ? { thread_id: threadId } : {} },
    }),
  );
  page.items.forEach((plan) => usePlanStore.getState().put(plan));
  return page.items;
}

function keep(plan: Plan): Plan {
  usePlanStore.getState().put(plan);
  return plan;
}

export async function editStep(
  plan: Plan,
  index: number,
  change: { included?: boolean; changes?: Record<string, unknown> },
) {
  return keep(
    unwrap(
      await api.PATCH('/api/v1/{organisation_id}/assistant/plans/{plan_id}/steps/{index}', {
        params: { path: { plan_id: plan.id, index } },
        body: { revision: plan.revision, ...change },
      }),
    ),
  );
}

export async function refreshPlan(plan: Plan) {
  return keep(
    unwrap(
      await api.POST('/api/v1/{organisation_id}/assistant/plans/{plan_id}/refresh', {
        params: { path: { plan_id: plan.id } },
        body: { revision: plan.revision },
      }),
    ),
  );
}

export async function stopPlan(plan: Plan) {
  return keep(
    unwrap(
      await api.POST('/api/v1/{organisation_id}/assistant/plans/{plan_id}/cancel', {
        params: { path: { plan_id: plan.id } },
      }),
    ),
  );
}

/** Approve an undo or retry plan on its card (conversation plans answer the pause). */
export async function approvePlan(plan: Plan) {
  return keep(
    unwrap(
      await api.POST('/api/v1/{organisation_id}/assistant/plans/{plan_id}/approve', {
        params: { path: { plan_id: plan.id } },
        body: { revision: plan.revision },
      }),
    ),
  );
}

/** Draft the plan that reverses this one's changes. */
export async function undoPlan(plan: Plan) {
  return keep(
    unwrap(
      await api.POST('/api/v1/{organisation_id}/assistant/plans/{plan_id}/undo', {
        params: { path: { plan_id: plan.id } },
      }),
    ),
  );
}

/** Draft the plan that runs this one's failed steps again. */
export async function retryPlan(plan: Plan) {
  return keep(
    unwrap(
      await api.POST('/api/v1/{organisation_id}/assistant/plans/{plan_id}/retry', {
        params: { path: { plan_id: plan.id } },
      }),
    ),
  );
}

/** Spend an M10 step-up token so the plan can be approved (ASK-MOB-BE-03). */
export async function planStepUp(
  plan: Plan,
  token: string,
): Promise<{ ok: true } | { ok: false; stepUpRequired: boolean; message: string }> {
  try {
    unwrap(
      await api.POST('/api/v1/{organisation_id}/assistant/plans/{plan_id}/step-up', {
        params: { path: { plan_id: plan.id } },
        body: { password: '' },
        headers: { 'X-Kora-Step-Up': token },
      }),
    );
    return { ok: true };
  } catch (error) {
    const message = errorText(error, "Couldn't confirm it's you.");
    return { ok: false, stepUpRequired: /expired|step-up/i.test(message), message };
  }
}

export function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
