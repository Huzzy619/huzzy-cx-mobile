import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { haptic } from '@/lib/haptics';
import { useSession } from '@/stores/session';
import { toast } from '@/ui';

import type { ApprovalSummary } from './api';
import { actionLine } from './model';
import { approveOnPhone, rejectOnPhone, type Outcome } from './step-up';

/**
 * Approve or reject with feedback: a busy state, a haptic, a toast, and the lists refreshed.
 * Cancelling Face ID is quiet; anything else says what went wrong.
 */
export function useDecide() {
  const client = useQueryClient();
  const org = useSession((s) => s.principal?.organisationId ?? '');
  const [busy, setBusy] = useState<{ id: string; verb: 'approve' | 'reject' } | null>(null);

  async function run(id: string, verb: 'approve' | 'reject', work: () => Promise<Outcome>, done: string) {
    setBusy({ id, verb });
    const result = await work();
    setBusy(null);
    await client.invalidateQueries({ queryKey: ['org', org, 'approvals'] });
    if (result.ok) {
      haptic.confirm();
      toast({ kind: 'success', message: done });
    } else if (result.reason !== 'cancelled') {
      toast({ kind: 'error', message: result.message });
    }
    return result.ok;
  }

  return {
    busy,
    approve: (approval: ApprovalSummary) =>
      run(approval.id, 'approve', () => approveOnPhone(approval.id, `Approve ${actionLine(approval)}`), 'Approved'),
    reject: (approval: ApprovalSummary, reason: string) =>
      run(approval.id, 'reject', () => rejectOnPhone(approval.id, reason), 'Rejected'),
  };
}
