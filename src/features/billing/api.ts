import { useQuery } from '@tanstack/react-query';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { useSession } from '@/stores/session';

export type BillingSummary = components['schemas']['BillingSummaryRead'];
export type Invoice = components['schemas']['InvoiceRead'];
export type Invoices = components['schemas']['InvoicesRead'];

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

export function useBillingSummary() {
  const org = useOrg();
  return useQuery({
    queryKey: qk.billing(org),
    queryFn: async () => unwrap(await api.GET('/api/v1/{organisation_id}/billing/summary')),
    enabled: Boolean(org),
  });
}

export function useInvoices() {
  const org = useOrg();
  return useQuery({
    queryKey: qk.invoices(org),
    queryFn: async () => unwrap(await api.GET('/api/v1/{organisation_id}/billing/invoices')),
    enabled: Boolean(org),
  });
}
