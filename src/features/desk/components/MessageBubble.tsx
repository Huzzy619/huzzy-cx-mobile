import * as WebBrowser from 'expo-web-browser';
import { memo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { formatTime } from '@/core/format';
import { maskPII } from '@/core/pii';
import { makeStyles, useTheme } from '@/theme';
import { Icon, Text, toast } from '@/ui';

import { attachmentUrl, type ThreadMessage } from '../api';
import { DELIVERY_LABEL, deliveryOf } from '../model';

const ATTACHMENT_NAME: Record<string, string> = { image: 'Photo', audio: 'Voice note', video: 'Video' };

export type Bubble = Omit<ThreadMessage, 'transcript'> & { transcript?: string; local?: boolean };

/**
 * MOB-CMP-21: customer on the left, agent on the right, with delivery state. Failed messages
 * say why and offer Retry. Attachments open through a short-lived link, never saved.
 */
export const MessageBubble = memo(function MessageBubble({
  message,
  interactionId,
  onRetry,
}: {
  message: Bubble;
  interactionId: string;
  onRetry?: (message: Bubble) => void;
}) {
  const styles = useStyles();
  const mine = message.direction === 'outbound';
  const delivery = mine ? deliveryOf(message.status) : 'received';
  const failed = delivery === 'failed';
  const label = DELIVERY_LABEL[delivery];
  const time = message.created_at ? formatTime(Date.parse(message.created_at)) : '';

  return (
    <View style={[styles.wrap, mine ? styles.right : styles.left]}>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs, failed && styles.failed]}>
        {message.attachments.map((attachment) => (
          <AttachmentChip
            key={attachment.id}
            interactionId={interactionId}
            id={attachment.id}
            kind={attachment.kind}
            name={attachment.filename || ATTACHMENT_NAME[attachment.kind] || 'Document'}
            local={!!message.local}
          />
        ))}
        {message.body ? <Text variant="body">{maskPII(message.body)}</Text> : null}
        {message.transcript ? <Text variant="body">{maskPII(message.transcript)}</Text> : null}
      </View>
      <View style={[styles.meta, mine && styles.metaRight]}>
        {time ? (
          <Text variant="caption" color="textMuted">
            {time}
          </Text>
        ) : null}
        {label ? (
          <Text variant="caption" color={failed ? 'critical' : 'textMuted'} testID={`delivery-${message.id}`}>
            {failed && message.error ? message.error : label}
          </Text>
        ) : null}
        {failed && onRetry ? (
          <Pressable onPress={() => onRetry(message)} accessibilityRole="button" hitSlop={8}>
            <Text variant="caption" color="brandText" weight="medium">
              Retry
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
});

function AttachmentChip({
  interactionId,
  id,
  kind,
  name,
  local,
}: {
  interactionId: string;
  id: string;
  kind: string;
  name: string;
  local: boolean;
}) {
  const styles = useStyles();
  const theme = useTheme();
  const [opening, setOpening] = useState(false);
  async function open() {
    if (local) return;
    setOpening(true);
    try {
      const { url } = await attachmentUrl(interactionId, id);
      await WebBrowser.openBrowserAsync(url);
    } catch {
      toast({ kind: 'error', message: 'The attachment could not be opened.' });
    } finally {
      setOpening(false);
    }
  }
  return (
    <Pressable
      onPress={() => void open()}
      style={styles.chip}
      accessibilityRole="button"
      accessibilityLabel={`Open ${name}`}
    >
      {opening ? (
        <ActivityIndicator color={theme.colors.textMuted} />
      ) : (
        <Icon name={kind === 'image' ? 'image' : 'document'} size={18} color="textSecondary" />
      )}
      <Text variant="footnote" numberOfLines={1} style={styles.chipName}>
        {name}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { paddingHorizontal: t.sizes.gutter, marginBottom: t.space.md, maxWidth: '100%' },
  left: { alignItems: 'flex-start', paddingRight: t.space.huge },
  right: { alignItems: 'flex-end', paddingLeft: t.space.huge },
  bubble: { gap: t.space.xs, paddingHorizontal: t.space.md, paddingVertical: t.space.sm, borderRadius: t.radius.card },
  theirs: { backgroundColor: t.colors.surface },
  mine: { backgroundColor: t.colors.infoBg },
  failed: { borderWidth: 1, borderColor: t.colors.critical },
  meta: { flexDirection: 'row', gap: t.space.sm, marginTop: t.space.xxs, alignItems: 'center' },
  metaRight: { justifyContent: 'flex-end' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.sm,
    padding: t.space.sm,
    borderRadius: t.radius.control,
    backgroundColor: t.colors.sunken,
    minHeight: 44,
  },
  chipName: { flexShrink: 1 },
}));
