import { FlashList } from '@shopify/flash-list';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { maskPII } from '@/core/pii';
import { ASK_ABOUT_LABEL, useAskAbout, usePageContext } from '@/features/assistant';
import { usePrivateScreen } from '@/lib/privacy';
import { useRealtimeState } from '@/lib/realtime';
import { makeStyles, useTheme } from '@/theme';
import { showActions } from '@/ui';

import { MiniPlayer } from '../components/MiniPlayer';
import { ReplayBlock } from '../components/ReplayBlock';
import { ReplayHeader } from '../components/ReplayHeader';
import { TimelineRow } from '../components/TimelineRow';
import { ToolCallCard } from '../components/ToolCallCard';
import { TurnBubble } from '../components/TurnBubble';
import { SPEAKER_LABEL, type Turn } from '../api';
import { useActiveTurn, useRecordingPlayback } from '../playback';
import { replayRows, replayTabs, rowKey, type Row, type Tab } from '../replay-rows';
import { toolsOldestFirst } from '../tool-calls';
import { searchTurns, turnsFromTranscripts } from '../transcript';
import { useReplay, useReplayLoadSpan } from '../use-replay';

/**
 * MOB-SCR-41 replay: header, recording, then Timeline / Transcript / Tools / Summary / Quality.
 * One virtualised list: the header scrolls away and long transcripts stay cheap; once the player
 * has scrolled away a mini player floats at the bottom. Replay data is never persisted, so offline
 * it says so instead of showing stale fragments.
 */
export function ConversationScreen() {
  // `t`: seconds to play from, when an Ask Kora answer's "play from here" opened the replay.
  const { id = '', t } = useLocalSearchParams<{ id: string; t?: string }>();
  usePrivateScreen(`replay-${id}`);
  const styles = useStyles();
  const theme = useTheme();
  // "Play from here" lands on the transcript, where the line being played is.
  const [tab, setTab] = useState<Tab>(t ? 'transcript' : 'timeline');
  const [query, setQuery] = useState('');
  const offline = useRealtimeState((s) => s.state === 'offline');

  const { conversation, timeline, transcripts, recordings, summary, quality, tools, refresh } = useReplay(id);
  const evaluation = quality.data?.items[0];
  const startedAt = conversation.data?.started_at;
  const caller = conversation.data?.customer?.display_name;
  // Ask Kora sees this conversation (ASK-CTX-11); the API looks it up itself.
  usePageContext('replay', {
    entity: { type: 'interaction', id, label: `Conversation with ${caller || 'unknown caller'}` },
    related: conversation.data?.customer ? [{ type: 'customer', id: conversation.data.customer.id }] : [],
  });

  const recordingItems = recordings.data?.items ?? [];
  const recording = recordingItems.find((r) => r.status === 'available');
  const purged = !recording && recordingItems.some((r) => r.status === 'purged');
  const playback = useRecordingPlayback(id, recording);
  const onSeek = recording ? playback.playFrom : undefined;
  usePlayFromLink(Number(t) || 0, onSeek);

  const askAbout = useAskAbout();
  const conversationEntity = { type: 'interaction', id, label: `Conversation with ${caller || 'unknown caller'}` };
  const turnMenu = (turn: Turn) =>
    showActions({
      title: SPEAKER_LABEL[turn.speaker],
      actions: [
        {
          label: ASK_ABOUT_LABEL,
          onPress: () =>
            askAbout(conversationEntity, "What's going on in this part of the conversation?", {
              kind: 'transcript',
              interactionId: id,
              from: turn.atSeconds ?? undefined,
              to: turn.atSeconds ?? undefined,
              text: `${SPEAKER_LABEL[turn.speaker]}: ${maskPII(turn.text)}`,
            }),
        },
      ],
    });

  const turns = useMemo(() => turnsFromTranscripts(transcripts.data?.items ?? []), [transcripts.data]);
  const shownTurns = useMemo(() => searchTurns(turns, query), [turns, query]);
  const activeTurn = useActiveTurn(playback.player, turns);
  const toolCalls = useMemo(() => toolsOldestFirst(tools.data?.items ?? []), [tools.data]);
  const pastPlayer = useScrolledPast();
  useReplayLoadSpan(id, timeline);

  const tabs = useMemo(() => replayTabs(toolCalls.length > 0, Boolean(evaluation)), [evaluation, toolCalls.length]);
  const rows = useMemo(
    () =>
      replayRows(tab, {
        timeline,
        transcripts,
        summary,
        turns,
        shownTurns,
        query,
        toolCalls,
        startedAt,
        evaluation,
        offline,
      }),
    [tab, timeline, transcripts, turns, shownTurns, query, toolCalls, startedAt, summary, evaluation, offline],
  );

  const header = (
    <ReplayHeader
      conversation={conversation}
      playback={playback}
      purged={purged}
      onPlayerLayout={pastPlayer.onTargetLayout}
      tabs={tabs}
      tab={tab}
      onTab={setTab}
      turns={turns}
      query={query}
      onQuery={setQuery}
    />
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Conversation' }} />
      <FlashList<Row>
        data={rows}
        keyExtractor={rowKey}
        getItemType={(r) => r.kind}
        renderItem={({ item }) => {
          switch (item.kind) {
            case 'timeline':
              return <TimelineRow item={item.item} last={item.last} />;
            case 'turn':
              return (
                <TurnBubble
                  turn={item.turn}
                  active={item.index === activeTurn}
                  query={query}
                  onSeek={onSeek}
                  onLongPress={turnMenu}
                />
              );
            case 'tool':
              return <ToolCallCard tool={item.tool} atSeconds={item.atSeconds} />;
            case 'block':
              return (
                <View style={styles.block}>
                  <ReplayBlock row={item} />
                </View>
              );
          }
        }}
        extraData={activeTurn}
        ListHeaderComponent={header}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        onScroll={pastPlayer.onScroll}
        scrollEventThrottle={100}
        refreshControl={
          <RefreshControl
            refreshing={conversation.isRefetching}
            onRefresh={refresh}
            tintColor={theme.colors.textMuted}
          />
        }
        testID="replay"
      />
      {playback.loaded && pastPlayer.past ? <MiniPlayer playback={playback} /> : null}
    </>
  );
}

/** Plays from the link's time once, as soon as there is a recording to play. */
function usePlayFromLink(seconds: number, playFrom: ((seconds: number) => void) | undefined) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || seconds <= 0 || !playFrom) return;
    done.current = true;
    playFrom(seconds);
  }, [seconds, playFrom]);
}

/**
 * Whether the list has scrolled past a view in its header (the full player). `contentInset.top`
 * covers the navigation bar the list scrolls under.
 */
function useScrolledPast() {
  const [bottom, setBottom] = useState<number | null>(null);
  const [past, setPast] = useState(false);
  return {
    past,
    onTargetLayout: (event: { nativeEvent: { layout: { y: number; height: number } } }) =>
      setBottom(event.nativeEvent.layout.y + event.nativeEvent.layout.height),
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentInset } = event.nativeEvent;
      setPast(bottom != null && contentOffset.y + contentInset.top > bottom);
    },
  };
}

const useStyles = makeStyles((t) => ({
  block: { paddingHorizontal: t.sizes.gutter, paddingBottom: t.space.md },
  // Room for the mini player, so the last row isn't hidden under it.
  content: { paddingBottom: t.space.huge * 2 },
}));
