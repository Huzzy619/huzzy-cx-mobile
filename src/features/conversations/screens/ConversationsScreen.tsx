import { FlashList } from '@shopify/flash-list';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';

import { enumLabel } from '@/core/labels';
import { humanize } from '@/core/format';
import { useDebounced } from '@/lib/hooks/useDebounced';
import { usePersona } from '@/stores/session';
import { makeStyles, useTheme } from '@/theme';
import { ASK_ABOUT_LABEL, useAskAbout, useKoraAction, usePageContext } from '@/features/assistant';
import { Button, Icon, Screen, SearchField, SegmentedControl, Sheet, showActions, Text } from '@/ui';

import {
  activeFilterCount,
  defaultView,
  rowsOf,
  useConversations,
  VIEWS,
  type Conversation,
  type ConversationFilters,
  type ConversationView,
} from '../api';
import { ConversationRow } from '../components/ConversationRow';

function openingView(linked: string | undefined, persona: string): ConversationView {
  return VIEWS.find((item) => item.value === linked)?.value ?? defaultView(persona);
}

const CHANNELS = ['voice', 'whatsapp', 'webchat', 'instagram', 'discord', 'tiktok'];
const STATUSES = ['in_progress', 'queued', 'ended', 'completed', 'abandoned', 'failed'];

/**
 * MOB-SCR-40: saved views, search (debounced), filter sheet, infinite scroll, pull to refresh.
 * Reads from the persisted cache offline.
 */
export function ConversationsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const router = useRouter();
  // The header is transparent on iOS: the controls start below it, and so does the list under them.
  const headerHeight = useHeaderHeight();
  const persona = usePersona();
  // A link can open a saved view, e.g. Ask Kora's "Show all in Conversations" (ASK-UI-22).
  const { view: linkedView } = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState(openingView(linkedView, persona));
  // The tab may already be open when a link asks for another view.
  const [lastLinked, setLastLinked] = useState(linkedView);
  if (linkedView !== lastLinked) {
    setLastLinked(linkedView);
    if (linkedView) setView(openingView(linkedView, persona));
  }
  const [search, setSearch] = useState('');
  const [channel, setChannel] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const q = useDebounced(search, 350);

  const filters: ConversationFilters = useMemo(() => ({ view, q, channel, status }), [view, q, channel, status]);
  const query = useConversations(filters);
  const rows = useMemo(() => rowsOf(query.data?.pages), [query.data]);
  const open = useCallback((id: string) => router.push(`/conversations/${id}`), [router]);
  const askAbout = useAskAbout();
  const menu = (row: Conversation) =>
    showActions({
      title: row.customer?.display_name || 'Unknown customer',
      actions: [
        {
          label: ASK_ABOUT_LABEL,
          onPress: () =>
            askAbout(
              {
                type: 'interaction',
                id: row.id,
                label: `Conversation with ${row.customer?.display_name || 'unknown caller'}`,
              },
              'What happened in this conversation?',
            ),
        },
      ],
    });
  // Ask Kora may switch the saved view: it only changes what is shown (AK21, tier view).
  useKoraAction({
    id: 'view-mine',
    label: 'Show my conversations',
    tier: 'view',
    target: 'view',
    run: () => setView('mine'),
  });
  useKoraAction({
    id: 'view-all',
    label: 'Show all conversations',
    tier: 'view',
    target: 'view',
    run: () => setView('all'),
  });
  useKoraAction({
    id: 'view-escalated',
    label: 'Show escalated conversations',
    tier: 'view',
    target: 'view',
    run: () => setView('escalated'),
  });
  useKoraAction({
    id: 'view-simulations',
    label: 'Show test conversations',
    tier: 'view',
    target: 'view',
    run: () => setView('simulations'),
  });
  usePageContext('conversations', { filters: { view: [view] }, summary: view === 'mine' ? 'Mine' : undefined });
  const filterCount = activeFilterCount(filters);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => setSheet(true)}
              accessibilityRole="button"
              accessibilityLabel={filterCount ? `Filters, ${filterCount} on` : 'Filters'}
              hitSlop={12}
              testID="conversations-filter"
            >
              <Icon name="filter" size={22} color={filterCount ? 'brand' : 'textPrimary'} />
            </Pressable>
          ),
        }}
      />
      <View style={[styles.controls, { marginTop: headerHeight }]}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Customer name, reference or phone"
          testID="conversations-search"
        />
        <SegmentedControl segments={VIEWS} value={view} onChange={setView} />
      </View>
      <Screen
        query={{ ...query, data: query.data ? rows : undefined }}
        scroll={false}
        isEmpty={(data) => data.length === 0}
        empty={
          q || filterCount
            ? { title: 'No matches', body: 'Try another name, or clear the filters.' }
            : view === 'mine'
              ? { title: 'Nothing handled yet', body: 'Conversations you take show up here.' }
              : { title: 'No conversations yet', body: 'Calls and chats appear here as they happen.' }
        }
      >
        {(data) => (
          <FlashList<Conversation>
            data={data}
            keyExtractor={(row) => row.id}
            renderItem={({ item }) => <ConversationRow row={item} onPress={open} onLongPress={menu} />}
            ItemSeparatorComponent={Separator}
            contentInsetAdjustmentBehavior="automatic"
            onEndReached={() => {
              if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
            }}
            onEndReachedThreshold={0.6}
            refreshControl={
              <RefreshControl
                refreshing={query.isRefetching && !query.isFetchingNextPage}
                onRefresh={() => void query.refetch()}
                tintColor={theme.colors.textMuted}
              />
            }
            ListFooterComponent={
              query.isFetchingNextPage ? (
                <ActivityIndicator style={styles.footer} color={theme.colors.textMuted} />
              ) : null
            }
            testID="conversations-list"
          />
        )}
      </Screen>
      <Sheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Filter conversations"
        testID="conversations-filters"
      >
        <View style={styles.sheet}>
          <ChipGroup
            title="Channel"
            options={CHANNELS}
            value={channel}
            label={(v) => enumLabel('channel', v)}
            onChange={setChannel}
          />
          <ChipGroup title="Status" options={STATUSES} value={status} label={humanize} onChange={setStatus} />
          <View style={styles.sheetActions}>
            <Button
              title="Clear"
              variant="ghost"
              onPress={() => {
                setChannel(null);
                setStatus(null);
              }}
            />
            <Button title="Done" onPress={() => setSheet(false)} testID="filters-done" />
          </View>
        </View>
      </Sheet>
    </>
  );
}

function Separator() {
  const styles = useStyles();
  return <View style={styles.separator} />;
}

function ChipGroup({
  title,
  options,
  value,
  label,
  onChange,
}: {
  title: string;
  options: string[];
  value: string | null;
  label: (v: string) => string;
  onChange: (v: string | null) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <Text variant="footnote" color="textMuted">
        {title}
      </Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const on = value === option;
          return (
            <Pressable
              key={option}
              onPress={() => onChange(on ? null : option)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              testID={`filter-${option}`}
            >
              <Text variant="footnote" color={on ? 'onBrand' : 'textPrimary'}>
                {label(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  controls: { gap: t.space.md, paddingHorizontal: t.sizes.gutter, paddingTop: t.space.md, paddingBottom: t.space.sm },
  separator: { height: 1, marginLeft: t.sizes.gutter + 48, backgroundColor: t.colors.borderSoft },
  footer: { paddingVertical: t.space.xl },
  sheet: { gap: t.space.xl, padding: t.sizes.gutter, paddingBottom: t.space.xxl },
  group: { gap: t.space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  chip: {
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  chipOn: { backgroundColor: t.colors.brand, borderColor: t.colors.brand },
  sheetActions: { flexDirection: 'row', justifyContent: 'space-between' },
}));
