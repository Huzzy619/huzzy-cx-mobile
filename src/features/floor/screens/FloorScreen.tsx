import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { formatWait } from '@/core/format';
import { ASK_ABOUT_LABEL, useAskAbout, usePageContext } from '@/features/assistant';
import { useRealtimeState } from '@/lib/realtime';
import { setWidgetQueue } from '@/lib/widgets';
import { makeStyles, toneColors, useTheme } from '@/theme';
import {
  EmptyState,
  MetricTile,
  Screen,
  Section,
  SegmentedControl,
  Sheet,
  showActions,
  Text,
  toast,
  TwoPane,
  useSizeClass,
} from '@/ui';

import { useFloor, type Floor, type FloorLive, type FloorQueue } from '../api';
import { LiveRow, PersonRow, QueueRow } from '../components/FloorRows';
import { LiveSheet } from '../components/LiveSheet';
import {
  detailFor,
  floorAlerts,
  freshnessLabel,
  type FloorAlert,
  type FloorDetail,
  type FloorSelection,
} from '../live';

type Tab = 'queues' | 'live' | 'people';

/**
 * MOB-SCR-20 Floor: live KPIs, the alerts that need a supervisor, then queues, live
 * conversations and people. Live over the socket; polls every 15 s without it.
 * A queue or person opens in a sheet on a phone and in a side pane on a tablet (M13).
 */
export function FloorScreen() {
  const floor = useFloor();
  usePageContext('floor');
  return (
    <Screen query={floor} scroll={false}>
      {(data) => <FloorBody floor={data} />}
    </Screen>
  );
}

function FloorBody({ floor }: { floor: Floor }) {
  const styles = useStyles();
  const askAbout = useAskAbout();
  const live = useRealtimeState((s) => s.state === 'live');
  const now = useNow(5_000);
  const [tab, setTab] = useState<Tab>('queues');
  const [openLiveId, setOpenLiveId] = useState<string | null>(null);
  const [selected, setSelected] = useState<FloorSelection | null>(null);
  const wide = useSizeClass() === 'regular';
  const alerts = floorAlerts(floor);
  const detail = detailFor(floor, selected);
  // Read from the latest floor, so the sheet stays current and closes when the conversation ends.
  const openLive = floor.live.find((row) => row.interaction_id === openLiveId) ?? null;
  const showLive = (row: FloorLive) => setOpenLiveId(row.interaction_id);

  const showQueue = (queue: FloorQueue) => setSelected({ kind: 'queue', id: queue.id });
  const openAlert = (alert: FloorAlert) => {
    const queue = floor.queues.find((row) => row.id === alert.queueId);
    if (queue) showQueue(queue);
  };

  const list = (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Text variant="footnote" color={live ? 'verified' : 'textMuted'} testID="floor-freshness">
        {freshnessLabel(floor.generated_at, now, live)}
      </Text>

      <KpiStrip floor={floor} />

      {alerts.length > 0 ? (
        <Section title="Needs attention">
          <View style={styles.group}>
            {alerts.map((alert) => (
              <AlertRow key={alert.id} alert={alert} onPress={() => openAlert(alert)} />
            ))}
          </View>
        </Section>
      ) : null}

      <SegmentedControl
        segments={[
          { value: 'queues', label: 'Queues', count: floor.queues.length },
          { value: 'live', label: 'Live', count: floor.live.length },
          { value: 'people', label: 'People', count: floor.people.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      <View style={styles.group}>
        {tab === 'queues' &&
          floor.queues.map((queue, i) => (
            <QueueRow
              key={queue.id}
              queue={queue}
              onPress={() => showQueue(queue)}
              onLongPress={() =>
                chooseForWidget(queue, () =>
                  askAbout(
                    { type: 'queue', id: queue.id, label: `Queue ${queue.name}` },
                    'How is this queue doing today?',
                  ),
                )
              }
              last={i === floor.queues.length - 1}
            />
          ))}
        {tab === 'live' &&
          floor.live.map((row, i) => (
            <LiveRow
              key={row.interaction_id}
              row={row}
              onPress={() => showLive(row)}
              onLongPress={() =>
                showActions({
                  actions: [
                    {
                      label: ASK_ABOUT_LABEL,
                      onPress: () =>
                        askAbout(
                          { type: 'interaction', id: row.interaction_id, label: 'This live call' },
                          "What's happening on this call, and does it need help?",
                        ),
                    },
                  ],
                })
              }
              last={i === floor.live.length - 1}
            />
          ))}
        {tab === 'people' &&
          floor.people.map((person, i) => (
            <PersonRow
              key={person.agent_id}
              person={person}
              onPress={() => setSelected({ kind: 'person', id: person.agent_id })}
              onLongPress={() =>
                showActions({
                  title: person.name,
                  actions: [
                    {
                      label: ASK_ABOUT_LABEL,
                      onPress: () =>
                        askAbout(
                          { type: 'agent', id: person.agent_id, label: person.name },
                          'How is this agent doing today?',
                        ),
                    },
                  ],
                })
              }
              last={i === floor.people.length - 1}
            />
          ))}
      </View>

      {tab === 'queues' && floor.queues.length > 0 ? (
        <Text variant="footnote" color="textMuted">
          Touch and hold a queue to show it on your home-screen widget.
        </Text>
      ) : null}
    </ScrollView>
  );

  const liveSheet = <LiveSheet row={openLive} onClose={() => setOpenLiveId(null)} />;

  if (wide) {
    return (
      <>
        <TwoPane
          testID="floor-two-pane"
          list={list}
          detail={
            detail ? (
              <ScrollView contentContainerStyle={styles.content}>
                <Text variant="title" accessibilityRole="header">
                  {detail.title}
                </Text>
                <DetailBody detail={detail} onOpen={showLive} />
              </ScrollView>
            ) : (
              <EmptyState
                icon="floor"
                title="Nothing selected"
                body="Pick a queue or a person to see their conversations."
              />
            )
          }
        />
        {liveSheet}
      </>
    );
  }

  return (
    <>
      {list}
      {liveSheet}
      <DetailSheet
        detail={detail}
        onClose={() => setSelected(null)}
        onOpen={(row) => {
          setSelected(null);
          showLive(row);
        }}
      />
    </>
  );
}

function KpiStrip({ floor }: { floor: Floor }) {
  const styles = useStyles();
  const { kpis } = floor;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kpis}>
      <MetricTile label="Waiting" value={String(kpis.waiting)} />
      <MetricTile
        label="Oldest wait"
        value={kpis.oldest_wait_seconds !== null ? formatWait(kpis.oldest_wait_seconds) : '—'}
      />
      <MetricTile label="In target" value={kpis.service_level !== null ? `${kpis.service_level}%` : '—'} />
      <MetricTile label="Abandoned today" value={String(kpis.abandoned_today)} />
      <MetricTile label="With Kora AI" value={String(kpis.ai_live)} ai />
      <MetricTile label="With agents" value={String(kpis.people_live)} />
    </ScrollView>
  );
}

function AlertRow({ alert, onPress }: { alert: FloorAlert; onPress: () => void }) {
  const styles = useStyles();
  const theme = useTheme();
  const tone = toneColors(theme.colors, alert.tone);
  return (
    <Pressable
      onPress={onPress}
      disabled={!alert.queueId}
      style={[styles.alert, { backgroundColor: tone.bg }]}
      accessibilityRole={alert.queueId ? 'button' : undefined}
      testID={`alert-${alert.id}`}
    >
      <Text variant="body" weight="semibold" style={{ color: tone.fg }}>
        {alert.title}
      </Text>
      <Text variant="footnote" style={{ color: tone.fg }}>
        {alert.detail}
      </Text>
    </Pressable>
  );
}

/** Queue or person detail: a summary line and the live conversations that belong to it. */
function DetailBody({ detail, onOpen }: { detail: FloorDetail; onOpen: (row: FloorLive) => void }) {
  const styles = useStyles();
  const { summary, rows } = detail;
  return (
    <>
      <Text variant="footnote" color="textSecondary">
        {summary}
      </Text>
      <View style={styles.group}>
        {rows.length === 0 ? (
          <Text variant="footnote" color="textMuted" style={styles.none}>
            No live conversations.
          </Text>
        ) : (
          rows.map((row, i) => (
            <LiveRow key={row.interaction_id} row={row} onPress={() => onOpen(row)} last={i === rows.length - 1} />
          ))
        )}
      </View>
    </>
  );
}

function DetailSheet({
  detail,
  onClose,
  onOpen,
}: {
  detail: FloorDetail | null;
  onClose: () => void;
  onOpen: (row: FloorLive) => void;
}) {
  return (
    <Sheet visible={detail !== null} onClose={onClose} title={detail?.title ?? ''}>
      {detail ? <DetailBody detail={detail} onOpen={onOpen} /> : null}
    </Sheet>
  );
}

/** Re-render every `ms` so the freshness label keeps counting. */
function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.lg, paddingBottom: t.space.huge },
  kpis: { gap: t.space.sm },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  alert: { padding: t.space.md, gap: 2 },
  none: { padding: t.space.md },
}));

/** Long-press a queue: show it on the queue widget (M12). */
function chooseForWidget(queue: FloorQueue, askAbout: () => void) {
  showActions({
    title: queue.name,
    actions: [
      {
        label: 'Show on home-screen widget',
        onPress: () => {
          setWidgetQueue(queue.id);
          toast({ kind: 'success', message: `${queue.name} shows on your queue widget.` });
        },
      },
      { label: ASK_ABOUT_LABEL, onPress: askAbout },
    ],
  });
}
