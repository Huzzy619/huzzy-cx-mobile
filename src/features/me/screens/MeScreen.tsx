import { useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { View } from 'react-native';

import { formatDuration } from '@/core/format';
import { ConversationRow, rowsOf, useConversations } from '@/features/conversations';
import { useSession } from '@/stores/session';
import { makeStyles } from '@/theme';
import { Avatar, Button, ListRow, MetricTile, Screen, Section, Text } from '@/ui';

import { myDay } from '../model';

const MINE = { view: 'mine' as const, q: '', channel: null, status: null };

/** MOB-SCR-14 (read parts): my day, my recent conversations, settings. */
export function MeScreen() {
  const styles = useStyles();
  const router = useRouter();
  const principal = useSession((s) => s.principal);
  const mine = useConversations(MINE);
  const rows = useMemo(() => rowsOf(mine.data?.pages), [mine.data]);
  const day = useMemo(() => myDay(rows), [rows]);
  const open = useCallback((id: string) => router.push(`/conversations/${id}`), [router]);

  return (
    <Screen query={{ ...mine, data: mine.data ? rows : undefined }}>
      {(data) => (
        <View style={styles.content}>
          <View style={styles.head}>
            <Avatar name={principal?.name ?? '?'} size={56} />
            <View style={styles.flex}>
              <Text variant="title">{principal?.name ?? ''}</Text>
              <Text variant="footnote" color="textMuted">
                {principal?.organisationName ?? ''}
              </Text>
            </View>
          </View>

          <Section title="Today">
            <View style={styles.tiles} testID="me-day">
              <MetricTile label="Handled" value={String(day.handled)} />
              <MetricTile label="Average handle" value={formatDuration(day.averageHandleSeconds)} />
            </View>
          </Section>

          <Section
            title="My recent conversations"
            action={<Button title="See all" variant="ghost" onPress={() => router.push('/conversations')} />}
          >
            <View style={styles.group}>
              {data.length ? (
                data.slice(0, 10).map((row) => <ConversationRow key={row.id} row={row} onPress={open} />)
              ) : (
                <Text variant="body" color="textMuted" style={styles.empty}>
                  Conversations you take show up here.
                </Text>
              )}
            </View>
          </Section>

          <View style={styles.group}>
            <ListRow title="My quality reviews" chevron onPress={() => router.push('/quality')} testID="me-reviews" />
            <ListRow
              title="Settings"
              chevron
              separator={false}
              onPress={() => router.push('/settings')}
              testID="me-settings"
            />
          </View>
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.xxl },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  flex: { flex: 1, gap: t.space.xxs },
  tiles: { flexDirection: 'row', gap: t.space.md },
  group: { borderRadius: t.radius.card, overflow: 'hidden', backgroundColor: t.colors.surface },
  empty: { padding: t.space.lg },
}));
