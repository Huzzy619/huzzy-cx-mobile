import * as QuickActions from 'expo-quick-actions';
import type { RouterAction } from 'expo-quick-actions/router';
import { useEffect } from 'react';

import { usePresence } from '@/features/desk';
import { useCounts } from '@/stores/counts';
import { usePersona, useSession } from '@/stores/session';

/**
 * Long-press the app icon (M12, MOB-SCOPE-08): Go available / Go away, Open floor, Approvals with
 * the count, Search customers. Each opens a route (`params.href`); presence changes happen on the
 * Desk (`?go=`), so the person sees the result.
 */
export type QuickActionInput = {
  permissions: readonly string[];
  /** The desk status, or null when this person has no desk. */
  presence: string | null;
  approvals: number | null;
  canSearchCustomers: boolean;
};

// iOS shows four at most.
const MAX_ACTIONS = 4;

export function quickActionsFor(input: QuickActionInput): RouterAction[] {
  const actions: RouterAction[] = [];
  if (input.presence !== null) {
    actions.push(
      input.presence === 'available'
        ? { id: 'presence.away', title: 'Go away', icon: 'symbol:moon', params: { href: '/desk?go=away' } }
        : {
            id: 'presence.available',
            title: 'Go available',
            icon: 'symbol:checkmark.circle',
            params: { href: '/desk?go=available' },
          },
    );
  }
  if (input.permissions.includes('floor:read')) {
    actions.push({ id: 'floor', title: 'Open floor', icon: 'symbol:person.3', params: { href: '/floor' } });
  }
  if (input.permissions.includes('approvals:decide')) {
    actions.push({
      id: 'approvals',
      title: 'Approvals',
      subtitle: input.approvals ? `${input.approvals} waiting` : null,
      icon: 'symbol:checkmark.seal',
      params: { href: '/approvals' },
    });
  }
  if (input.canSearchCustomers) {
    actions.push({ id: 'search', title: 'Search customers', icon: 'search', params: { href: '/customers' } });
  }
  return actions.slice(0, MAX_ACTIONS);
}

/** Keeps the icon's quick actions current. Mounted once in the signed-in layout; cleared on leaving it. */
export function useQuickActions() {
  const persona = usePersona();
  const permissions = useSession((s) => s.principal?.permissions);
  const hasDesk = persona === 'agent' || persona === 'supervisor';
  const presence = usePresence({ enabled: hasDesk });
  const approvals = useCounts((s) => s.approvals);
  const status = hasDesk ? (presence.data?.status ?? null) : null;

  useEffect(() => {
    const items = quickActionsFor({
      permissions: permissions ?? [],
      presence: status,
      approvals,
      canSearchCustomers: persona === 'agent',
    });
    void QuickActions.setItems(items).catch(() => undefined);
  }, [permissions, status, approvals, persona]);

  useEffect(() => () => void QuickActions.setItems([]).catch(() => undefined), []);
}
