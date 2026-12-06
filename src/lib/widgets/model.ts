import type { components } from '@/api/schema';
import { formatDuration, humanize } from '@/core/format';

/**
 * What the home-screen widgets show (M12, MOB-SCOPE-06). The app words everything here and
 * writes one snapshot; the iOS and Android widgets only lay it out. Aggregate numbers and queue
 * names only: widgets are on the home and lock screens, so never a customer.
 */
export type WidgetKind = 'queue' | 'fleet' | 'day';
export type WidgetSummary = components['schemas']['WidgetSummaryOut'];
type QueueSummary = components['schemas']['WidgetQueueOut'];
type FleetSummary = components['schemas']['WidgetFleetOut'];
type DaySummary = components['schemas']['WidgetDayOut'];

export const WIDGET_PERMISSION: Record<WidgetKind, string> = {
  queue: 'floor:read',
  fleet: 'analytics:read',
  day: 'interactions:action',
};

export type WidgetCard = {
  title: string;
  value: string;
  detail: string;
  /** A short warning in the critical colour ("Past target", "Credits low"), or null. */
  alert: string | null;
  /** Where a tap goes: a kora:// link (src/lib/linking/paths.ts). */
  link: string;
  action?: { label: string; link: string };
};

export type WidgetSnapshot = {
  v: 1;
  signedIn: boolean;
  updatedAt: number;
  /** Opens Kora when the widget has nothing for this person. */
  appLink: string;
  widgets: Partial<Record<WidgetKind, WidgetCard>>;
  /** For action links the extension builds itself (the Live Activity's End button, M13). */
  linkKey?: string;
};

/** The widgets this person may see, from their permissions. */
export function widgetKindsFor(permissions: readonly string[]): WidgetKind[] {
  return (Object.keys(WIDGET_PERMISSION) as WidgetKind[]).filter((kind) =>
    permissions.includes(WIDGET_PERMISSION[kind]),
  );
}

/** A kora:// link that says it came from a widget, so taps can be counted. */
export function widgetLink(scheme: string, path: string, kind: WidgetKind, extra: Record<string, string> = {}) {
  const query = new URLSearchParams({ ...extra, from: 'widget', kind });
  return `${scheme}://app${path}?${query.toString()}`;
}

const percent = (value: number | null | undefined) => (value == null ? '—' : `${Math.round(value)}%`);

export function queueCard(queue: QueueSummary, scheme: string): WidgetCard {
  const longest =
    queue.oldest_wait_seconds == null ? 'No one waiting' : `Longest ${formatDuration(queue.oldest_wait_seconds)}`;
  return {
    title: queue.queue_name,
    value: `${queue.waiting} waiting`,
    detail: `${longest} · ${percent(queue.service_level)} in target`,
    alert: queue.breaching ? 'Past target' : null,
    link: widgetLink(scheme, '/supervisor', 'queue'),
  };
}

export function fleetCard(fleet: FleetSummary, scheme: string): WidgetCard {
  return {
    title: 'Today',
    value: `${percent(fleet.ai_resolved_rate)} AI resolved`,
    detail: `${percent(fleet.escalated_rate)} escalated · ${fleet.conversations} conversations`,
    alert: fleet.credits_low ? 'Credits low' : null,
    link: widgetLink(scheme, '', 'fleet'),
  };
}

/** `linkKey` lets the "Go available" button act; without it the link only opens the Desk. */
export function dayCard(day: DaySummary, scheme: string, linkKey = ''): WidgetCard {
  const available = day.presence === 'available';
  const status = humanize(day.presence);
  return {
    title: 'My day',
    value: `${day.handled_today} handled`,
    detail: day.open_now ? `${status} · ${day.open_now} open now` : status,
    alert: null,
    link: widgetLink(scheme, '/workspace/omnichannel', 'day'),
    action: available
      ? undefined
      : {
          label: 'Go available',
          link: widgetLink(scheme, '/workspace/omnichannel', 'day', {
            go: 'available',
            ...(linkKey ? { k: linkKey } : {}),
          }),
        },
  };
}

export function cardFor(summary: WidgetSummary, scheme: string, linkKey = ''): WidgetCard | null {
  if (summary.kind === 'queue' && summary.queue) return queueCard(summary.queue, scheme);
  if (summary.kind === 'fleet' && summary.fleet) return fleetCard(summary.fleet, scheme);
  if (summary.kind === 'day' && summary.day) return dayCard(summary.day, scheme, linkKey);
  return null;
}

export function buildSnapshot(summaries: WidgetSummary[], scheme: string, now: number, linkKey = ''): WidgetSnapshot {
  const widgets: WidgetSnapshot['widgets'] = {};
  for (const summary of summaries) {
    const card = cardFor(summary, scheme, linkKey);
    if (card) widgets[summary.kind] = card;
  }
  return { v: 1, signedIn: true, updatedAt: now, appLink: `${scheme}://app`, widgets, ...(linkKey ? { linkKey } : {}) };
}

/** After sign-out or an organisation switch the widgets say "Sign in to Kora". */
export function signedOutSnapshot(scheme: string, now: number): WidgetSnapshot {
  return { v: 1, signedIn: false, updatedAt: now, appLink: `${scheme}://app`, widgets: {} };
}
