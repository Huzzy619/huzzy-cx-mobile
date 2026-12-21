import { formatWait, timeAgo } from '@/core/format';
import { enumLabel } from '@/core/labels';
import { maskPII } from '@/core/pii';
import { Badge, ListRow, PresenceDot, type Presence } from '@/ui';

import type { FloorLive, FloorPerson, FloorQueue } from '../api';

/** MOB-CMP-23 QueueRow. */
export function QueueRow({
  queue,
  onPress,
  onLongPress,
  last,
}: {
  queue: FloorQueue;
  onPress: () => void;
  onLongPress?: () => void;
  last: boolean;
}) {
  const wait = queue.oldest_wait_seconds;
  const breached = wait !== null && queue.target_wait_seconds > 0 && wait > queue.target_wait_seconds;
  const parts = [
    `${queue.waiting} waiting`,
    wait !== null ? `oldest ${formatWait(wait)}` : null,
    queue.service_level !== null ? `${queue.service_level}% in target` : null,
  ].filter(Boolean);
  return (
    <ListRow
      mark={{ record: `queue:${queue.id}` }}
      title={queue.name}
      subtitle={parts.join(' · ')}
      trailing={breached ? <Badge label="Past target" tone="critical" /> : undefined}
      chevron
      onPress={onPress}
      onLongPress={onLongPress}
      separator={!last}
      testID={`queue-${queue.id}`}
    />
  );
}

const HANDLED_LABEL: Record<FloorLive['handled_by'], string> = {
  person: 'Agent',
  waiting: 'Waiting',
  ai: 'Kora AI',
};

export function LiveRow({
  row,
  onPress,
  onLongPress,
  last,
}: {
  row: FloorLive;
  onPress: () => void;
  onLongPress?: () => void;
  last: boolean;
}) {
  const who = row.handled_by === 'person' && row.agent_name ? row.agent_name : HANDLED_LABEL[row.handled_by];
  const parts = [enumLabel('channel', row.channel), row.queue, who, row.started_at ? timeAgo(row.started_at) : null];
  return (
    <ListRow
      mark={{ record: `interaction:${row.interaction_id}` }}
      title={maskPII(row.customer ?? 'Customer')}
      subtitle={parts.filter(Boolean).join(' · ')}
      trailing={row.handled_by === 'waiting' ? <Badge label="Waiting" tone="degraded" /> : undefined}
      chevron
      onPress={onPress}
      onLongPress={onLongPress}
      separator={!last}
      testID={`live-${row.interaction_id}`}
    />
  );
}

/** Our presence words map onto the dot's colours. */
const DOT: Record<string, Presence> = {
  available: 'available',
  busy: 'busy',
  after_call_work: 'busy',
  away: 'away',
  offline: 'offline',
};

/** MOB-CMP-23 AgentRow. */
export function PersonRow({
  person,
  onPress,
  onLongPress,
  last,
}: {
  person: FloorPerson;
  onPress: () => void;
  onLongPress?: () => void;
  last: boolean;
}) {
  const open = person.active_interactions;
  return (
    <ListRow
      mark={{ record: `agent:${person.agent_id}` }}
      title={person.name}
      subtitle={`${enumLabel('presence', person.presence)}${open ? ` · ${open} open` : ''}`}
      leading={<PresenceDot presence={DOT[person.presence] ?? 'offline'} />}
      chevron
      onPress={onPress}
      onLongPress={onLongPress}
      separator={!last}
      testID={`person-${person.agent_id}`}
    />
  );
}
