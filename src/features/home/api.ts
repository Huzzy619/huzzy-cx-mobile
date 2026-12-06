import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';

import { api, unwrap } from '@/api';
import { qk } from '@/api/query-keys';
import type { components } from '@/api/schema';
import { queryClient } from '@/lib/query/client';
import { refreshWidgets } from '@/lib/widgets';
import { usePreferences } from '@/stores/preferences';
import { useSession } from '@/stores/session';

export type Home = components['schemas']['HomeOut'];
export type Fleet = components['schemas']['FleetOut'];
export type FloorKpis = components['schemas']['FloorKpisOut'];
export type TopIssue = components['schemas']['TopIssueOut'];
export type ChannelHealth = components['schemas']['ChannelHealthOut'];
export type Workspace = components['schemas']['WorkspaceOut'];
export type Reports = components['schemas']['ReportsOut'];
export type Period = Home['period'];

/** Home refreshes on focus and every minute while it is on screen, unless data saver is on (M11 §6). */
export const HOME_REFRESH_MS = 60_000;

function useOrg() {
  return useSession((s) => s.principal?.organisationId ?? '');
}

export function useHome(period: Period) {
  const org = useOrg();
  const focused = useIsFocused();
  // Data saver: refresh on focus and pull only, never on a timer.
  const dataSaver = usePreferences((p) => p.dataSaver);
  return useQuery({
    queryKey: qk.home(org, period),
    queryFn: async () => {
      const home = unwrap(await api.GET('/api/v1/{organisation_id}/mobile/home', { params: { query: { period } } }));
      // Home refreshed: the widgets follow (at most once a minute, M12).
      void refreshWidgets().catch(() => undefined);
      return home;
    },
    enabled: Boolean(org),
    refetchInterval: focused && !dataSaver ? HOME_REFRESH_MS : false,
    refetchOnMount: 'always',
  });
}

export function useReports(period: Period) {
  const org = useOrg();
  return useQuery({
    queryKey: qk.reports(org, period),
    queryFn: async () =>
      unwrap(await api.GET('/api/v1/{organisation_id}/mobile/reports', { params: { query: { period } } })),
    enabled: Boolean(org),
  });
}

/** Re-test an integration's connection; the API holds the secrets, the phone never sees them. */
export async function retryIntegration(sourceId: string) {
  return unwrap(
    await api.POST('/api/v1/{organisation_id}/integrations/sources/{source_id}/test', {
      params: { path: { source_id: sourceId } },
    }),
  );
}

/** A live `queue.metrics` frame keeps the floor strip on every cached Home current. */
export function applyHomeFloor(metrics: Record<string, unknown>) {
  const org = useSession.getState().principal?.organisationId;
  const kpis = metrics.kpis as FloorKpis | undefined;
  if (!org || !kpis) return;
  queryClient.setQueriesData<Home>({ queryKey: ['org', org, 'home'] }, (home) =>
    home && home.floor ? { ...home, floor: kpis } : home,
  );
}
