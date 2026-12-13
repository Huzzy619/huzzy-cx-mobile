import { formatWait } from '@/core/format';
import { enumLabel } from '@/core/labels';
import { queryClient } from '@/lib/query/client';

import type { Floor, FloorLive, FloorMetrics, FloorPerson, FloorQueue } from './api';

/**
 * The live floor (M09), pure so it is unit-tested. `queue.metrics` frames replace everything but
 * people; `agent.presence` frames replace one person. Alerts are worked out from the numbers.
 */

export function mergeMetrics(floor: Floor, metrics: FloorMetrics): Floor {
  return { ...floor, ...metrics };
}

export function mergePresence(floor: Floor, person: FloorPerson): Floor {
  const known = floor.people.some((row) => row.agent_id === person.agent_id);
  const people = known
    ? floor.people.map((row) => (row.agent_id === person.agent_id ? person : row))
    : [...floor.people, person];
  return { ...floor, people };
}

export type FloorAlert = {
  id: string;
  tone: 'critical' | 'degraded';
  title: string;
  detail: string;
  queueId?: string;
};

/** Close to target means at least this share of it. */
const NEAR_TARGET = 0.75;
/** More customers waiting than this many per available person is a spike. */
const SPIKE_PER_PERSON = 2;

function queueAlert(queue: FloorQueue): FloorAlert | null {
  const wait = queue.oldest_wait_seconds;
  if (wait === null || !queue.target_wait_seconds) return null;
  if (wait > queue.target_wait_seconds) {
    return {
      id: `breach:${queue.id}`,
      tone: 'critical',
      title: `${queue.name} is past its wait target`,
      detail: `Oldest wait ${formatWait(wait)} · target ${formatWait(queue.target_wait_seconds)}`,
      queueId: queue.id,
    };
  }
  if (wait >= queue.target_wait_seconds * NEAR_TARGET) {
    return {
      id: `long:${queue.id}`,
      tone: 'degraded',
      title: `Long wait in ${queue.name}`,
      detail: `Oldest wait ${formatWait(wait)} · target ${formatWait(queue.target_wait_seconds)}`,
      queueId: queue.id,
    };
  }
  return null;
}

/** The top alerts, most serious first: SLA breaches, long waits, then an escalation spike. */
export function floorAlerts(floor: Pick<Floor, 'queues' | 'people' | 'kpis'>): FloorAlert[] {
  const alerts = floor.queues.map(queueAlert).filter((alert): alert is FloorAlert => alert !== null);
  const available = floor.people.filter((person) => person.presence === 'available').length;
  if (floor.kpis.waiting > Math.max(1, available) * SPIKE_PER_PERSON) {
    alerts.push({
      id: 'spike',
      tone: 'degraded',
      title: 'Escalations are piling up',
      detail: `${floor.kpis.waiting} waiting · ${available} available`,
    });
  }
  return alerts.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'critical' ? -1 : 1));
}

/** "Live", or how old the numbers are when the floor is polling. */
export function freshnessLabel(generatedAt: string, now: number, live: boolean): string {
  if (live) return 'Live';
  const seconds = Math.max(0, Math.round((now - Date.parse(generatedAt)) / 1000));
  return seconds < 5 ? 'Updated just now' : `Updated ${formatWait(seconds)} ago`;
}

// --- The opened queue or person ---------------------------------------------------------

/** Only the id is kept, so the detail is read from the latest floor and stays live. */
export type FloorSelection = { kind: 'queue' | 'person'; id: string };

export type FloorDetail = { title: string; summary: string; rows: FloorLive[] };

function queueSummary(queue: FloorQueue): string {
  const parts = [
    `${queue.waiting} waiting`,
    queue.oldest_wait_seconds !== null ? `oldest ${formatWait(queue.oldest_wait_seconds)}` : null,
    `target ${formatWait(queue.target_wait_seconds)}`,
    queue.service_level !== null ? `${queue.service_level}% in target today` : null,
    `${queue.abandoned_today} abandoned today`,
  ];
  return parts.filter(Boolean).join(' · ');
}

/** A summary line and the live conversations; null when nothing is selected or it has gone. */
export function detailFor(floor: Floor, selected: FloorSelection | null): FloorDetail | null {
  if (!selected) return null;
  if (selected.kind === 'queue') {
    const queue = floor.queues.find((row) => row.id === selected.id);
    if (!queue) return null;
    const rows = floor.live.filter((row) => row.queue === queue.name);
    return { title: queue.name, summary: queueSummary(queue), rows };
  }
  const person = floor.people.find((row) => row.agent_id === selected.id);
  if (!person) return null;
  const rows = floor.live.filter((row) => row.agent_name === person.name);
  return { title: person.name, summary: enumLabel('presence', person.presence), rows };
}

// --- Writing frames into the cache ------------------------------------------------------

const isFloorQuery = { predicate: (query: { queryKey: readonly unknown[] }) => query.queryKey[2] === 'floor' };

export function applyFloorMetrics(metrics: Record<string, unknown>) {
  queryClient.setQueriesData<Floor>(isFloorQuery, (floor) =>
    floor ? mergeMetrics(floor, metrics as FloorMetrics) : floor,
  );
}

export function applyAgentPresence(person: Record<string, unknown>) {
  queryClient.setQueriesData<Floor>(isFloorQuery, (floor) =>
    floor ? mergePresence(floor, person as FloorPerson) : floor,
  );
}
