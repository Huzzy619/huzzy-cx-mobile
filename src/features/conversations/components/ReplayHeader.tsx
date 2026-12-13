import { useRouter } from 'expo-router';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';

import { formatDateTime, formatDuration, humanize } from '@/core/format';
import { enumLabel } from '@/core/labels';
import { makeStyles } from '@/theme';
import { Badge, ErrorPanel, Icon, SearchField, SegmentedControl, StatusBadge, Text } from '@/ui';

import { durationSeconds, SPEAKER_LABEL, type Conversation, type Turn } from '../api';
import type { Playback } from '../playback';
import type { Tab } from '../replay-rows';
import { AudioPlayer } from './AudioPlayer';
import { ReplayLoading } from './ReplayLoading';

/** What scrolls above the list: the conversation, its recording, the tabs and transcript search. */
export function ReplayHeader({
  conversation,
  playback,
  purged,
  onPlayerLayout,
  tabs,
  tab,
  onTab,
  turns,
  query,
  onQuery,
}: {
  conversation: { data?: Conversation; error: unknown; refetch: () => unknown };
  playback: Playback;
  /** The recording existed but the retention policy removed it. */
  purged: boolean;
  onPlayerLayout: (event: LayoutChangeEvent) => void;
  tabs: { value: Tab; label: string }[];
  tab: Tab;
  onTab: (tab: Tab) => void;
  turns: Turn[];
  query: string;
  onQuery: (query: string) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.header}>
      {conversation.data ? (
        <ConversationCard row={conversation.data} />
      ) : conversation.error ? (
        <ErrorPanel error={conversation.error} onRetry={() => void conversation.refetch()} />
      ) : (
        <ReplayLoading />
      )}
      {playback.recording ? (
        <View onLayout={onPlayerLayout}>
          <AudioPlayer playback={playback} />
        </View>
      ) : null}
      {purged ? (
        <Text variant="footnote" color="textMuted">
          The recording was deleted under the retention policy.
        </Text>
      ) : null}
      <SegmentedControl segments={tabs} value={tab} onChange={onTab} />
      {tab === 'transcript' && turns.length ? <TranscriptTools turns={turns} query={query} onQuery={onQuery} /> : null}
    </View>
  );
}

function ConversationCard({ row }: { row: Conversation }) {
  const styles = useStyles();
  const seconds = durationSeconds(row);
  return (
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
  );
}

/** Search above the transcript, with how many turns each side spoke. */
function TranscriptTools({ turns, query, onQuery }: { turns: Turn[]; query: string; onQuery: (q: string) => void }) {
  const styles = useStyles();
  const aiTurns = turns.filter((turn) => turn.speaker === 'ai').length;
  const customerTurns = turns.filter((turn) => turn.speaker === 'customer').length;
  return (
    <View style={styles.transcriptTools}>
      <SearchField
        value={query}
        onChangeText={onQuery}
        placeholder="Search transcript"
        accessibilityLabel="Search transcript"
        testID="transcript-search"
      />
      <Text variant="caption" color="textMuted" tabular>
        {`${SPEAKER_LABEL.ai} · ${aiTurns}    ${SPEAKER_LABEL.customer} · ${customerTurns}`}
      </Text>
    </View>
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

const useStyles = makeStyles((t) => ({
  header: { gap: t.space.lg, padding: t.sizes.gutter },
  card: { gap: t.space.sm, padding: t.space.lg, borderRadius: t.radius.card, backgroundColor: t.colors.surface },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  flex: { flex: 1 },
  badges: { flexDirection: 'row', gap: t.space.xs, flexWrap: 'wrap' },
  link: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, paddingTop: t.space.xs, minHeight: 44 },
  transcriptTools: { gap: t.space.sm },
}));
