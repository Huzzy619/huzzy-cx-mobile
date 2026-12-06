import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { setAppBadge } from '@/lib/push/badge';
import { usePollInterval } from '@/lib/data-saver';
import { pollingSeconds, useMobileConfig } from '@/lib/remote-config';
import { useRealtimeState } from '@/lib/realtime';
import { useSession } from '@/stores/session';

export type InboxItem = components['schemas']['InboxOut'];
export type InboxPage = components['schemas']['PagedInboxOut'];

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

/** The inbox. Live frames (`notification.toast`) invalidate it; when the socket is down it polls. */
export function useInbox() {
  const org = useOrg();
  const live = useRealtimeState((s) => s.state === 'live');
  const config = useMobileConfig().data;
  const refetchInterval = usePollInterval(live ? false : pollingSeconds(config, 'inbox', 60) * 1000);
  return useQuery({
    queryKey: qk.notifications(org),
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/{organisation_id}/notifications', { params: { query: { page_size: 50 } } })),
    enabled: Boolean(org),
    refetchInterval,
  });
}

/** Optimistic: the row reads as read at once, rolled back if the server says no. */
export function useMarkRead() {
  const client = useQueryClient();
  const org = useOrg();
  const key = qk.notifications(org);
  return useMutation({
    mutationFn: async (itemId: string) =>
      unwrap(
        await api.POST('/api/v1/{organisation_id}/notifications/{item_id}/read', {
          params: { path: { item_id: itemId } },
        }),
      ),
    onMutate: async (itemId) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<InboxPage>(key);
      if (previous) client.setQueryData<InboxPage>(key, markRead(previous, itemId, new Date().toISOString()));
      return { previous };
    },
    onError: (_e, _id, context) => context?.previous && client.setQueryData(key, context.previous),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
}

export function useMarkAllRead() {
  const client = useQueryClient();
  const org = useOrg();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/v1/{organisation_id}/notifications/read-all')),
    onSettled: () => client.invalidateQueries({ queryKey: qk.notifications(org) }),
  });
}

export function markRead(page: InboxPage, itemId: string, at: string): InboxPage {
  return {
    ...page,
    items: page.items.map((item) => (item.id === itemId && !item.read_at ? { ...item, read_at: at } : item)),
  };
}

export function unreadCount(page: InboxPage | undefined): number {
  return page?.items.filter((item) => !item.read_at).length ?? 0;
}

export type InboxFilter = 'unread' | 'all';

export function visibleItems(page: InboxPage | undefined, filter: InboxFilter): InboxItem[] {
  const items = page?.items ?? [];
  return filter === 'unread' ? items.filter((item) => !item.read_at) : items;
}

const ID = /^[A-Za-z0-9-]{1,64}$/;

/** Where an inbox row opens (same targets as the push's `kora.route`); null = nowhere to go. */
export function inboxRoute(item: Pick<InboxItem, 'payload'>): string | null {
  const payload = (item.payload ?? {}) as Record<string, unknown>;
  const id = (key: string) =>
    typeof payload[key] === 'string' && ID.test(payload[key] as string) ? payload[key] : null;
  const event = typeof payload.event_type === 'string' ? payload.event_type : '';
  const interaction = id('interaction_id') ?? (event.startsWith('interaction.') ? id('aggregate_id') : null);
  if (interaction) return `/conversations/${interaction}`;
  if (event.startsWith('high_risk_action.')) {
    const action = id('request_id') ?? id('aggregate_id');
    if (action) return `/approvals/${action}`;
  }
  return null;
}

export type DayGroup = { key: string; title: string; items: InboxItem[] };

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** Today / Yesterday / date sections, newest first (items arrive newest first). */
export function groupByDay(items: InboxItem[], now: Date, formatDay: (d: Date) => string): DayGroup[] {
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const groups: DayGroup[] = [];
  for (const item of items) {
    const date = new Date(item.created_at);
    const key = dayKey(date);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      const title = key === today ? 'Today' : key === yesterday ? 'Yesterday' : formatDay(date);
      group = { key, title, items: [] };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

/** Keeps the app icon badge equal to unread items (MOB-PUSH-30) while signed in. */
export function useInboxBadge() {
  const inbox = useInbox();
  const unread = unreadCount(inbox.data);
  const known = inbox.data !== undefined;
  useEffect(() => {
    if (known) setAppBadge(unread);
  }, [known, unread]);
}
