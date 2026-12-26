import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { useSession } from '@/stores/session';

export type Customer = components['schemas']['CustomerRead'];
export type CustomerDetail = components['schemas']['CustomerDetailRead'];
export type CustomerIdentifier = components['schemas']['CustomerIdentifierOut'];
type CustomerPage = components['schemas']['PagedCustomerListItem'];

const PAGE_SIZE = 40;

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

export function nextCustomerPage(last: CustomerPage): number | undefined {
  return last.page * last.page_size < last.count ? last.page + 1 : undefined;
}

/** Search (server-side `q`) with infinite scroll. The list is persisted for offline reading. */
export function useCustomers(q: string) {
  const org = useOrg();
  const term = q.trim();
  return useInfiniteQuery({
    queryKey: qk.customers(org, term),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/customers', {
          params: { query: { page: pageParam, page_size: PAGE_SIZE, ...(term ? { q: term } : {}) } },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: nextCustomerPage,
    enabled: Boolean(org),
  });
}

/** Detail with masked identifiers; kept in memory only (not persisted). */
export function useCustomer(id: string) {
  const org = useOrg();
  return useQuery({
    queryKey: qk.customer(org, id),
    queryFn: async () =>
      unwrap(
        await api.GET('/api/v1/{organisation_id}/customers/{customer_id}', {
          params: { path: { customer_id: id } },
        }),
      ),
    enabled: Boolean(org && id),
  });
}

/** Audited server-side; the value lives only in the MaskedValue that asked for it. */
export async function revealIdentifier(customerId: string, identifierId: string): Promise<string> {
  const result = unwrap(
    await api.POST('/api/v1/{organisation_id}/customers/{customer_id}/identifiers/{identifier_id}/reveal', {
      params: { path: { customer_id: customerId, identifier_id: identifierId } },
    }),
  );
  return result.value;
}

export const IDENTIFIER_LABEL: Record<string, string> = { phone: 'Phone', crm_id: 'CRM ID' };

/** Revealing needs the recordings/transcripts permission (same gate as the API). */
export function canReveal(permissions: readonly string[] | undefined): boolean {
  return Boolean(permissions?.includes('interactions:record'));
}

export function customerRows(pages: CustomerPage[] | undefined): Customer[] {
  const seen = new Set<string>();
  return (pages ?? []).flatMap((p) => p.items).filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}
