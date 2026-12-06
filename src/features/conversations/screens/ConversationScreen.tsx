import { FlashList } from '@shopify/flash-list';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Sentry from '@sentry/react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';

import { formatDateTime, formatDuration, humanize } from '@/core/format';
import { enumLabel } from '@/core/labels';
import { maskPII } from '@/core/pii';
import { usePrivateScreen } from '@/lib/privacy';
import { useRealtimeState } from '@/lib/realtime';
import { makeStyles, useTheme } from '@/theme';
import {
  Badge,
  EmptyState,
  ErrorPanel,
  Icon,
  ProvenanceLabel,
  SegmentedControl,
  SkeletonRow,
  StatusBadge,
  Text,
} from '@/ui';

import {
  durationSeconds,
  isForbidden,
  parseTranscript,
  useConversation,
  useQuality,
  useRecordings,
  useSummary,
  useTimeline,
  useTranscripts,
  type Evaluation,
  type Summary,
  type TimelineItem,
  type Turn,
} from '../api';
import { AudioPlayer } from '../components/AudioPlayer';
import { TimelineRow, TurnRow } from '../components/TimelineRow';

type Tab = 'timeline' | 'transcript' | 'summary' | 'quality';

type Row =
  | { kind: 'timeline'; item: TimelineItem; last: boolean }
  | { kind: 'turn'; turn: Turn }
  | { kind: 'block'; key: string; node: ReactNode };

/**
 * MOB-SCR-41 replay: header, recording, then Timeline / Transcript / Summary / Quality. One
 * virtualised list: the header scrolls away and long transcripts stay cheap. Replay data is never
 * persisted, so offline it says so instead of showing stale fragments.
 */
export function ConversationScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  usePrivateScreen(`replay-${id}`);
  const styles = useStyles();
  const theme = useTheme();
  const [tab, setTab] = useState<Tab>('timeline');
  const offline = useRealtimeState((s) => s.state === 'offline');

  const conversation = useConversation(id);
  const timeline = useTimeline(id);
  const transcripts = useTranscripts(id);
  const recordings = useRecordings(id);
  const summary = useSummary(id);
  const quality = useQuality(id);
  const evaluation = quality.data?.items[0];

  // Replay load span: open → timeline visible (M05 §8). No ids or content on the span.
  const span = useRef<ReturnType<typeof Sentry.startInactiveSpan> | null>(null);
  useEffect(() => {
    span.current = Sentry.startInactiveSpan({ name: 'replay.load', op: 'ui.load' });
    return () => span.current?.end();
  }, [id]);
  useEffect(() => {
    if (timeline.data === undefined && !timeline.error) return;
    span.current?.setAttribute('outcome', timeline.error ? 'error' : 'ok');
    span.current?.end();
    span.current = null;
  }, [timeline.data, timeline.error]);

  const tabs = useMemo(
    () => [
      { value: 'timeline' as const, label: 'Timeline' },
      { value: 'transcript' as const, label: 'Transcript' },
      { value: 'summary' as const, label: 'Summary' },
      ...(evaluation ? [{ value: 'quality' as const, label: 'Quality' }] : []),
    ],
    [evaluation],
  );

  const rows: Row[] = useMemo(() => {
    const block = (key: string, node: ReactNode): Row[] => [{ kind: 'block', key, node }];
    const state = (query: { data?: unknown; error: unknown; isPending: boolean; refetch: () => unknown }) => {
      if (query.data !== undefined) return null;
      if (isForbidden(query.error))
        return block(
          'forbidden',
          <EmptyState
            icon="lock"
            title="Not available to your role"
            body="Ask a supervisor if you need this part of the conversation."
          />,
        );
      if (offline)
        return block(
          'offline',
          <EmptyState title="You're offline" body="Replays need a connection; they aren't stored on this phone." />,
        );
      if (query.error) return block('error', <ErrorPanel error={query.error} onRetry={() => void query.refetch()} />);
      return block('loading', <Loading />);
    };
    switch (tab) {
      case 'timeline': {
        const waiting = state(timeline);
        if (waiting) return waiting;
        const items = timeline.data?.items ?? [];
        if (!items.length) return block('empty', <EmptyState title="Nothing on the timeline yet" />);
        return items.map((item, i) => ({ kind: 'timeline', item, last: i === items.length - 1 }));
      }
      case 'transcript': {
        const waiting = state(transcripts);
        if (waiting) return waiting;
        const text = (transcripts.data?.items ?? [])
          .map((t) => t.text)
          .filter(Boolean)
          .join('\n');
        const turns = parseTranscript(text);
        if (!turns.length)
          return block(
            'empty',
            <EmptyState title="No transcript yet" body="Transcripts are produced after a call ends." />,
          );
        return turns.map((turn) => ({ kind: 'turn', turn }));
      }
      case 'summary': {
        const waiting = state(summary);
        if (waiting) return waiting;
        if (!summary.data)
          return block(
            'empty',
            <EmptyState title="No summary yet" body="The AI summary appears shortly after the conversation ends." />,
          );
        return block('summary', <SummaryCard summary={summary.data} />);
      }
      case 'quality':
        return evaluation ? block('quality', <QualityCard evaluation={evaluation} />) : [];
    }
  }, [tab, timeline, transcripts, summary, evaluation, offline]);

  const row = conversation.data;
  const recording = recordings.data?.items.find((r) => r.status === 'available');
  const seconds = row ? durationSeconds(row) : null;

  const header = (
    <View style={styles.header}>
      {row ? (
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <Text variant="title" numberOfLines={1} style={styles.flex}>
              {row.customer?.display_name || 'Unknown customer'}
            </Text>
            <StatusBadge status={row.status} />
          </View>
          <Text variant="footnote" color="textMuted">
            {[enumLabel('channel', row.channel), enumLabel('direction', row.direction), row.queue?.name]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text variant="footnote" color="textMuted">
            {[row.started_at ? formatDateTime(row.started_at) : null, seconds != null ? formatDuration(seconds) : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <View style={styles.badges}>
            {row.is_simulation ? <Badge label="Test" tone="info" /> : null}
            {row.disposition_code ? <Badge label={humanize(row.disposition_code)} /> : null}
          </View>
          {row.customer ? <CustomerLink id={row.customer.id} /> : null}
        </View>
      ) : conversation.error ? (
        <ErrorPanel error={conversation.error} onRetry={() => void conversation.refetch()} />
      ) : (
        <Loading />
      )}
      {recording ? <AudioPlayer interactionId={id} recording={recording} /> : null}
      <SegmentedControl segments={tabs} value={tab} onChange={setTab} />
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Conversation' }} />
      <FlashList<Row>
        data={rows}
        keyExtractor={(r, i) => (r.kind === 'block' ? r.key : r.kind === 'timeline' ? `t${i}` : `u${i}`)}
        getItemType={(r) => r.kind}
        renderItem={({ item }) =>
          item.kind === 'timeline' ? (
            <TimelineRow item={item.item} last={item.last} />
          ) : item.kind === 'turn' ? (
            <TurnRow turn={item.turn} />
          ) : (
            <View style={styles.block}>{item.node}</View>
          )
        }
        ListHeaderComponent={header}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            refreshing={conversation.isRefetching}
            onRefresh={() => {
              void conversation.refetch();
              void timeline.refetch();
              void transcripts.refetch();
              void summary.refetch();
            }}
            tintColor={theme.colors.textMuted}
          />
        }
        testID="replay"
      />
    </>
  );
}

function CustomerLink({ id }: { id: string }) {
  const router = useRouter();
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => router.push(`/customers/${id}`)}
      style={styles.link}
      accessibilityRole="link"
      testID="replay-customer"
    >
      <Text variant="footnote" color="brandText">
        Customer profile
      </Text>
      <Icon name="chevronRight" size={12} color="brandText" />
    </Pressable>
  );
}

function Loading() {
  const theme = useTheme();
  return (
    <View testID="state-loading" style={{ paddingVertical: theme.space.md }}>
      <SkeletonRow />
      <SkeletonRow />
      <ActivityIndicator color={theme.colors.textMuted} />
    </View>
  );
}

function SummaryCard({ summary }: { summary: Summary }) {
  const styles = useStyles();
  const fields: [string, string][] = [
    ['Intent', summary.primary_intent],
    ['Category', summary.issue_category],
    ['Suggested outcome', summary.disposition_draft],
  ].filter((f): f is [string, string] => Boolean(f[1]));
  return (
    <View style={styles.card} testID="replay-summary">
      <View style={styles.cardTop}>
        <ProvenanceLabel kind="ai" />
        {summary.review_status ? <StatusBadge status={summary.review_status} /> : null}
      </View>
      <Text variant="body">{maskPII(summary.executive_summary || summary.summary)}</Text>
      {fields.map(([label, value]) => (
        <View key={label} style={styles.field}>
          <Text variant="caption" color="textMuted">
            {label}
          </Text>
          <Text variant="body">{humanize(value)}</Text>
        </View>
      ))}
    </View>
  );
}

function QualityCard({ evaluation }: { evaluation: Evaluation }) {
  const styles = useStyles();
  const breakdown = Object.entries(evaluation.score_breakdown ?? {});
  return (
    <View style={styles.card} testID="replay-quality">
      <View style={styles.cardTop}>
        <Text variant="title" tabular>
          {evaluation.total_score != null ? `${Math.round(evaluation.total_score)}` : '—'}
        </Text>
        <ProvenanceLabel kind="ai" />
        <StatusBadge status={evaluation.status} />
      </View>
      {breakdown.map(([criterion, value]) => (
        <View key={criterion} style={styles.cardTop}>
          <Text variant="body" style={styles.flex}>
            {humanize(criterion)}
          </Text>
          <Text variant="body" tabular>
            {typeof value === 'number'
              ? String(Math.round(value))
              : typeof value === 'object' && value && 'score' in value
                ? String((value as { score: unknown }).score)
                : '—'}
          </Text>
        </View>
      ))}
      {evaluation.agent_ack && evaluation.agent_ack !== 'none' ? (
        <Text variant="footnote" color="textMuted">
          {`Agent ${humanize(evaluation.agent_ack).toLowerCase()}`}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  header: { gap: t.space.lg, padding: t.sizes.gutter },
  card: { gap: t.space.sm, padding: t.space.lg, borderRadius: t.radius.card, backgroundColor: t.colors.surface },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  flex: { flex: 1 },
  badges: { flexDirection: 'row', gap: t.space.xs, flexWrap: 'wrap' },
  link: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, paddingTop: t.space.xs, minHeight: 44 },
  block: { paddingHorizontal: t.sizes.gutter },
  field: { gap: t.space.xxs },
}));
