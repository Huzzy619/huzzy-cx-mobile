import { useEffect } from 'react';

import { useCounts } from '@/stores/counts';

import { useApprovals, useCanDecide } from './api';
import { awaitingCount } from './model';

/**
 * The Approvals tab badge: how many wait on this person. Mounted once in the signed-in shell;
 * approval frames refetch the list, so it stays current without opening the tab.
 */
export function useApprovalsBadge() {
  const canDecide = useCanDecide();
  const { data } = useApprovals('pending', { enabled: canDecide });
  const setCount = useCounts((s) => s.setCount);
  const count = canDecide ? awaitingCount(data) : null;
  useEffect(() => setCount('approvals', count), [count, setCount]);
}
