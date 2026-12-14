import { formatMoney, humanize, timeAgo } from '@/core/format';

import type { ApprovalDetail, ApprovalSummary, Decision } from './api';

/** "Refund of ₦45,000": what will happen if it's approved. */
export function actionLine(
  approval: Pick<ApprovalSummary, 'code' | 'amount' | 'currency'> & Partial<Pick<ApprovalSummary, 'origin' | 'change'>>,
): string {
  // A step of someone's Ask Kora plan: the change itself, no money (AK08).
  if (approval.origin === 'ask_kora') return approval.change || 'A change';
  return `${humanize(approval.code || 'action')} of ${formatMoney(approval.amount, approval.currency)}`;
}

/** Who asked: the AI, a named person, or an agent we can't name. */
export function requesterLine(
  approval: Pick<ApprovalSummary, 'initiated_by' | 'initiator_name'> & Partial<Pick<ApprovalSummary, 'origin'>>,
): string {
  if (approval.initiated_by === 'ai_agent') return 'Kora AI';
  const who = approval.initiator_name || 'An agent';
  return approval.origin === 'ask_kora' ? `${who} via Ask Kora` : who;
}

export const URGENT_MS = 60 * 60 * 1000;

/** "3h 20m left", "12m left", "Overdue". Null when the policy has no window. */
export function timeLeft(expiresAt: string | null | undefined, now: number): string | null {
  if (!expiresAt) return null;
  const ms = Date.parse(expiresAt) - now;
  if (ms <= 0) return 'Overdue';
  const minutes = Math.ceil(ms / 60_000);
  if (minutes < 60) return `${minutes}m left`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ${minutes % 60}m left` : `${Math.floor(hours / 24)}d left`;
}

export type InboxGroups = { needsYou: ApprovalSummary[]; others: ApprovalSummary[] };

/**
 * Pending approvals split by who must act: "Needs you" first, soonest deadline first;
 * then the ones waiting on someone else (another role, or the viewer asked for it).
 */
export function groupPending(rows: ApprovalSummary[]): InboxGroups {
  const byDeadline = (a: ApprovalSummary, b: ApprovalSummary) =>
    (a.expires_at ? Date.parse(a.expires_at) : Infinity) - (b.expires_at ? Date.parse(b.expires_at) : Infinity);
  return {
    needsYou: rows.filter((row) => row.awaiting_me).sort(byDeadline),
    others: rows.filter((row) => !row.awaiting_me).sort(byDeadline),
  };
}

/** The tab badge: how many approvals wait on this person. */
export function awaitingCount(rows: ApprovalSummary[] | undefined): number | null {
  return rows ? rows.filter((row) => row.awaiting_me).length : null;
}

const VERB: Record<string, string> = { approved: 'Approved', rejected: 'Rejected' };

/** "Approved by Bola 2m ago". */
export function decisionLine(decision: Decision): string {
  const who = decision.approver_name?.split(' ')[0] || humanize(decision.role);
  const when = decision.decided_at ? ` ${timeAgo(decision.decided_at)}` : '';
  return `${VERB[decision.decision] ?? humanize(decision.decision)} by ${who}${when}`;
}

/** Once it no longer waits, the latest decision says who settled it ("decided elsewhere"). */
export function settledBy(approval: ApprovalDetail): Decision | null {
  if (approval.status === 'pending_approval') return null;
  return approval.decisions.at(-1) ?? null;
}

export const STATUS_WORD: Record<string, string> = {
  pending_approval: 'Waiting',
  approved: 'Approved',
  executing: 'Sending',
  succeeded: 'Done',
  failed: 'Failed',
  unknown: 'Check ledger',
  rejected: 'Rejected',
};

/** Reasons offered on the reject sheet; the first is the default. */
export const REJECT_REASONS = [
  'Not enough evidence',
  'Amount looks wrong',
  'Customer not verified',
  'Against policy',
] as const;
