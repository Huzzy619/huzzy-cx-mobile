import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';

import { formatDuration, humanize } from '@/core/format';
import { realtime } from '@/lib/realtime';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Badge } from '@/ui/Badge';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import type { LiveCallCardProps, QueueStatusProps } from '../catalog/schema';
import { recordHref } from '../records';

/**
 * Live answers (AK06, ASK-UI-30). A LiveCallCard follows its conversation over the workspace socket
 * while it is shown: new lines, the rolling summary, and the end, when it freezes and says how long
 * ago it ended. A live QueueStatus takes its figures from the floor's `queue.metrics` frames. Kora
 * only looks: the Floor tab has the controls to join. Same behaviour as web's `live-call-card.tsx`.
 */

type Line = NonNullable<LiveCallCardProps['lines']>[number];
type Summary = Pick<LiveCallCardProps, 'summary' | 'sentiment' | 'trend'>;

const LINES_SHOWN = 4;
export const LIVE_STATUSES = new Set([
  'routing',
  'ringing',
  'in_progress',
  'active',
  'on_hold',
  'transferring',
  'queued',
]);
const FLOOR_HREF = '/floor' as Href;

function useSecondsSince(since: number | null, every = 5_000): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [since, every]);
  return since === null ? null : Math.max(0, (now - since) / 1000);
}

function readLine(value: unknown): Line | null {
  if (!value || typeof value !== 'object') return null;
  const { speaker, text } = value as Record<string, unknown>;
  return typeof text === 'string' ? { speaker: typeof speaker === 'string' ? speaker : undefined, text } : null;
}

function readSummary(value: unknown): Summary | null {
  if (!value || typeof value !== 'object') return null;
  const state = value as Record<string, unknown>;
  return {
    summary: Array.isArray(state.lines) ? (state.lines as string[]).slice(0, 3) : undefined,
    sentiment: state.sentiment as Summary['sentiment'],
    trend: state.trend as Summary['trend'],
  };
}

/** Follows one live conversation; returns what the card shows now. */
export function useLiveCall(props: LiveCallCardProps) {
  const { interactionId } = props;
  const [lines, setLines] = useState<Line[]>(props.lines ?? []);
  const [summary, setSummary] = useState<Summary>({
    summary: props.summary,
    sentiment: props.sentiment,
    trend: props.trend,
  });
  const [endedAt, setEndedAt] = useState<number | null>(() => (LIVE_STATUSES.has(props.status) ? null : Date.now()));
  const live = endedAt === null;

  useEffect(() => {
    if (!live) return;
    const mine = (payload: Record<string, unknown>) => payload.interaction_id === interactionId;
    const stopWatching = realtime.watch(interactionId);
    const unsubscribe = [
      realtime.subscribe('watch.ok', ({ payload }) => {
        if (!mine(payload)) return;
        const caughtUp = (Array.isArray(payload.lines) ? payload.lines : []).map(readLine).filter(Boolean) as Line[];
        if (caughtUp.length) setLines(caughtUp.slice(-LINES_SHOWN));
        const state = readSummary(payload.summary);
        if (state) setSummary(state);
      }),
      realtime.subscribe('transcript.delta', ({ payload }) => {
        const line = mine(payload) ? readLine(payload.line) : null;
        if (line) setLines((current) => [...current, line].slice(-LINES_SHOWN));
      }),
      realtime.subscribe('assistant.live.summary', ({ payload }) => {
        const state = mine(payload) ? readSummary(payload.summary) : null;
        if (state) setSummary(state);
      }),
      realtime.subscribe('interaction.updated', ({ payload }) => {
        if (mine(payload) && typeof payload.status === 'string' && !LIVE_STATUSES.has(payload.status)) {
          setEndedAt(Date.now());
        }
      }),
    ];
    return () => {
      unsubscribe.forEach((stop) => stop());
      stopWatching();
    };
  }, [interactionId, live]);

  return { lines, summary, endedAt, live };
}

function handledByLabel({ handledBy, agentName }: Pick<LiveCallCardProps, 'handledBy' | 'agentName'>) {
  if (handledBy === 'person') return agentName || 'A person';
  if (handledBy === 'waiting') return 'Waiting for a person';
  return 'AI agent';
}

function mood({ sentiment, trend }: Summary): string | null {
  if (!sentiment) return null;
  const now = humanize(sentiment);
  return trend && trend !== 'steady' ? `${now}, ${trend}` : now;
}

export function LiveCallCard(props: LiveCallCardProps) {
  const styles = useStyles();
  const router = useRouter();
  const { interactionId, customer, channel, queue, startedAt, signals } = props;
  const { lines, summary, endedAt, live } = useLiveCall(props);
  const started = startedAt ? Date.parse(startedAt) : NaN;
  const onFor = useSecondsSince(live && !Number.isNaN(started) ? started : null);
  const endedFor = useSecondsSince(endedAt, 30_000);
  const feeling = mood(summary);

  return (
    <Card style={[styles.card, !live && styles.ended]} testID="kora-live-call">
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push(recordHref('interaction', interactionId))}
        style={styles.row}
      >
        <Text variant="footnote" weight="semibold" numberOfLines={1} style={styles.flex}>
          {customer || 'Unknown customer'}
        </Text>
        {live ? (
          <View testID="kora-live-badge">
            <Badge tone="critical" label={`Live${onFor != null ? ` · ${formatDuration(onFor)}` : ''}`} />
          </View>
        ) : (
          <View testID="kora-live-ended">
            <Badge label={`Ended ${Math.max(0, Math.round((endedFor ?? 0) / 60))} min ago`} />
          </View>
        )}
      </Pressable>
      <Text variant="caption" color="textMuted">
        {[humanize(channel), queue, handledByLabel(props)].filter(Boolean).join(' · ')}
      </Text>
      {signals?.length ? (
        <View style={styles.row} accessibilityLabel="Needs attention" testID="kora-live-signals">
          {signals.map((signal) => (
            <Badge key={signal.key} tone="degraded" label={signal.reason} />
          ))}
        </View>
      ) : null}
      {summary.summary?.length ? (
        <View testID="kora-live-summary">
          {summary.summary.map((line, index) => (
            <Text key={index} variant="footnote">
              {line}
            </Text>
          ))}
          {feeling ? (
            <Text variant="caption" color="textMuted">
              AI-judged sentiment: {feeling}
            </Text>
          ) : null}
        </View>
      ) : null}
      {lines.length ? (
        <View style={styles.quote} testID="kora-live-lines" accessibilityLiveRegion="polite">
          {lines.map((line, index) => (
            <Text key={index} variant="footnote">
              {line.speaker ? (
                <Text variant="footnote" weight="semibold" color="textMuted">
                  {line.speaker}:{' '}
                </Text>
              ) : null}
              {line.text}
            </Text>
          ))}
        </View>
      ) : null}
      <Pressable
        accessibilityRole="link"
        onPress={() => {
          haptic.selection();
          router.push(live ? FLOOR_HREF : recordHref('interaction', interactionId));
        }}
        hitSlop={8}
        style={styles.row}
      >
        <Icon name={live ? 'floor' : 'conversations'} size={12} color="brandText" />
        <Text variant="footnote" color="brandText">
          {live ? 'Join or help from the Floor' : 'Open the conversation'}
        </Text>
      </Pressable>
    </Card>
  );
}

type QueueFigures = Pick<QueueStatusProps, 'waiting' | 'longestWaitSeconds' | 'slaPct' | 'abandonedToday'>;

/** A live QueueStatus's figures, kept current from the floor's `queue.metrics` frames. */
export function useLiveQueue(props: QueueStatusProps): QueueFigures {
  const { queueId, live } = props;
  const [figures, setFigures] = useState<QueueFigures>({
    waiting: props.waiting,
    longestWaitSeconds: props.longestWaitSeconds,
    slaPct: props.slaPct,
    abandonedToday: props.abandonedToday,
  });
  useEffect(() => {
    if (!live) return;
    return realtime.subscribe('queue.metrics', ({ payload }) => {
      const queues = Array.isArray(payload.queues) ? (payload.queues as Record<string, unknown>[]) : [];
      const row = queues.find((queue) => queue.id === queueId);
      if (!row) return;
      setFigures({
        waiting: Number(row.waiting ?? 0),
        longestWaitSeconds: (row.oldest_wait_seconds as number | null) ?? undefined,
        slaPct: (row.service_level as number | null) ?? undefined,
        abandonedToday: (row.abandoned_today as number | null) ?? undefined,
      });
    });
  }, [queueId, live]);
  return figures;
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.md },
  ended: { opacity: 0.8 },
  row: { flexDirection: 'row', gap: t.space.sm, alignItems: 'center', flexWrap: 'wrap' },
  flex: { flex: 1 },
  quote: { gap: t.space.xs, borderLeftWidth: 2, borderLeftColor: t.colors.border, paddingLeft: t.space.sm },
}));
