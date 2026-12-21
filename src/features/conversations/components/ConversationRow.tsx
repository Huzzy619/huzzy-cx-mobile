import { memo, useRef } from 'react';
import { Pressable, View } from 'react-native';

import { formatDuration, timeAgo } from '@/core/format';
import { enumLabel } from '@/core/labels';
import { makeStyles } from '@/theme';
import { useKoraMark } from '@/ui/koraMarks';
import { Badge, Icon, StatusBadge, Text } from '@/ui';
import type { IconName } from '@/ui';

import { durationSeconds, type Conversation } from '../api';

const CHANNEL_ICON: Record<string, IconName> = { voice: 'voice', whatsapp: 'whatsapp' };

/** One conversation (MOB-CMP-23): customer, channel, queue, status, when and how long. */
export const ConversationRow = memo(function ConversationRow({
  row,
  onPress,
  onLongPress,
}: {
  row: Conversation;
  onPress: (id: string) => void;
  /** Long-press opens the row's menu (MOB-PRIN-19), e.g. "Ask Kora about this". */
  onLongPress?: (row: Conversation) => void;
}) {
  const styles = useStyles();
  const ref = useRef<React.ComponentRef<typeof Pressable>>(null);
  useKoraMark(ref, { record: `interaction:${row.id}` });
  const seconds = durationSeconds(row);
  const meta = [enumLabel('channel', row.channel), row.queue?.name, seconds != null ? formatDuration(seconds) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      ref={ref}
      onPress={() => onPress(row.id)}
      onLongPress={onLongPress ? () => onLongPress(row) : undefined}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${row.customer?.display_name || 'Unknown customer'}, ${meta}`}
      testID={`conversation-${row.id}`}
    >
      <View style={styles.icon}>
        <Icon name={CHANNEL_ICON[row.channel] ?? 'chat'} size={18} color="textMuted" />
      </View>
      <View style={styles.body}>
        <View style={styles.line}>
          <Text variant="body" weight="medium" numberOfLines={1} style={styles.name}>
            {row.customer?.display_name || 'Unknown customer'}
          </Text>
          <Text variant="caption" color="textMuted">
            {timeAgo(row.started_at)}
          </Text>
        </View>
        <View style={styles.line}>
          <Text variant="footnote" color="textMuted" numberOfLines={1} style={styles.name}>
            {meta}
          </Text>
          <View style={styles.badges}>
            {row.is_simulation ? <Badge label="Test" tone="info" /> : null}
            {row.is_sample ? <Badge label="Sample" /> : null}
            <StatusBadge status={row.status} />
          </View>
        </View>
      </View>
    </Pressable>
  );
});

const useStyles = makeStyles((t) => ({
  row: {
    flexDirection: 'row',
    gap: t.space.md,
    paddingHorizontal: t.sizes.gutter,
    paddingVertical: t.space.md,
    backgroundColor: t.colors.surface,
    minHeight: t.sizes.rowTwoLine,
  },
  pressed: { backgroundColor: t.colors.sunken },
  icon: {
    width: 36,
    height: 36,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.sunken,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: t.space.xxs, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  name: { flex: 1 },
  badges: { flexDirection: 'row', gap: t.space.xs },
}));
