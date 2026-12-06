import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { formatDate, timeAgo } from '@/core/format';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Button, ListRow, Screen, SegmentedControl, Text } from '@/ui';

import {
  groupByDay,
  inboxRoute,
  unreadCount,
  useInbox,
  useMarkAllRead,
  useMarkRead,
  visibleItems,
  type InboxFilter,
  type InboxItem,
} from '../api';

/**
 * Notification centre (MOB-SCR-43): Unread / All, grouped by day, swipe or tap to mark read,
 * deep links to the record. Live via `notification.toast` frames, offline from the encrypted cache.
 */
export function NotificationsScreen() {
  const styles = useStyles();
  const router = useRouter();
  const inbox = useInbox();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const unread = unreadCount(inbox.data);
  const [filter, setFilter] = useState<InboxFilter>('unread');

  const open = (item: InboxItem) => {
    if (!item.read_at) markRead.mutate(item.id);
    const route = inboxRoute(item);
    if (route) router.push(route as never);
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () =>
            unread > 0 ? (
              <Button
                title="Mark all read"
                variant="ghost"
                onPress={() => {
                  haptic.selection();
                  markAll.mutate();
                }}
                testID="mark-all-read"
              />
            ) : null,
        }}
      />
      <View style={styles.filter}>
        <SegmentedControl
          segments={[
            { value: 'unread', label: 'Unread', count: unread },
            { value: 'all', label: 'All' },
          ]}
          value={filter}
          onChange={setFilter}
        />
      </View>
      <Screen
        query={inbox}
        isEmpty={(page) => visibleItems(page, filter).length === 0}
        empty={
          filter === 'unread'
            ? { title: "You're all caught up", body: 'New alerts and mentions show up here.' }
            : { title: 'No notifications', body: 'Alerts and mentions for you show up here.' }
        }
      >
        {(page) => (
          <View style={styles.sections} testID="inbox">
            {groupByDay(visibleItems(page, filter), new Date(), (d) =>
              formatDate(d, { day: 'numeric', month: 'short' }),
            ).map((group) => (
              <View key={group.key} style={styles.section}>
                <Text variant="footnote" color="textMuted" style={styles.sectionTitle} accessibilityRole="header">
                  {group.title}
                </Text>
                <View style={styles.list}>
                  {group.items.map((item, i) => (
                    <InboxRow
                      key={item.id}
                      item={item}
                      last={i === group.items.length - 1}
                      onOpen={() => open(item)}
                      onMarkRead={() => markRead.mutate(item.id)}
                    />
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}
      </Screen>
    </>
  );
}

function InboxRow({
  item,
  last,
  onOpen,
  onMarkRead,
}: {
  item: InboxItem;
  last: boolean;
  onOpen: () => void;
  onMarkRead: () => void;
}) {
  const styles = useStyles();
  const row = (
    <ListRow
      title={item.title}
      subtitle={item.body || undefined}
      leading={<View style={[styles.dot, item.read_at ? styles.read : styles.unread]} />}
      trailing={
        <Text variant="caption" color="textMuted">
          {timeAgo(item.created_at)}
        </Text>
      }
      chevron={Boolean(inboxRoute(item))}
      separator={!last}
      onPress={onOpen}
      accessibilityHint={inboxRoute(item) ? 'Opens the record' : item.read_at ? undefined : 'Marks as read'}
      testID={`inbox-item-${item.id}`}
    />
  );
  if (item.read_at) return row;
  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={56}
      overshootRight={false}
      onSwipeableOpen={() => {
        haptic.selection();
        onMarkRead();
      }}
      renderRightActions={() => (
        <Pressable style={styles.swipe} onPress={onMarkRead} accessibilityRole="button" accessibilityLabel="Mark read">
          <Text variant="footnote" color="onBrand">
            Mark read
          </Text>
        </Pressable>
      )}
    >
      {row}
    </ReanimatedSwipeable>
  );
}

const useStyles = makeStyles((t) => ({
  filter: { paddingHorizontal: t.sizes.gutter, paddingTop: t.space.md },
  sections: { gap: t.space.xl, marginTop: t.space.md },
  section: { marginHorizontal: t.sizes.gutter, gap: t.space.sm },
  sectionTitle: { marginHorizontal: t.space.xs },
  list: { borderRadius: t.radius.card, overflow: 'hidden' },
  dot: { width: 8, height: 8, borderRadius: t.radius.full },
  unread: { backgroundColor: t.colors.brand },
  read: { borderWidth: 1, borderColor: t.colors.border },
  swipe: { backgroundColor: t.colors.brand, justifyContent: 'center', paddingHorizontal: t.space.xl },
}));
