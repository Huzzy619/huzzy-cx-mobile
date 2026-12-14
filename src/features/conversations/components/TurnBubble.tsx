import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { maskPII } from '@/core/pii';
import { makeStyles } from '@/theme';
import type { Colors } from '@/theme/colors';
import { Icon, ProvenanceLabel, Text } from '@/ui';

import { offsetLabel, SPEAKER_LABEL, type Speaker, type Turn } from '../api';
import { splitByMatch } from '../transcript';

/** The customer speaks on the trailing side, like the other person in a messaging app. */
const SIDE: Record<Speaker, 'leading' | 'trailing'> = {
  customer: 'trailing',
  ai: 'leading',
  agent: 'leading',
  system: 'leading',
};

const BUBBLE_COLOR: Record<Speaker, 'surface' | 'aiBg' | 'sunken'> = {
  customer: 'surface',
  ai: 'aiBg',
  agent: 'sunken',
  system: 'sunken',
};

const LABEL_COLOR: Record<Speaker, keyof Colors> = {
  customer: 'textSecondary',
  ai: 'ai',
  agent: 'textSecondary',
  system: 'textMuted',
};

/** The turn's time; a link that plays from there when the recording can be played. */
function TurnTime({ seconds, onSeek }: { seconds: number; onSeek?: (seconds: number) => void }) {
  const styles = useStyles();
  const label = offsetLabel(seconds * 1000);
  if (!onSeek) {
    return (
      <Text variant="caption" color="textMuted" mono tabular>
        {label}
      </Text>
    );
  }
  return (
    <Pressable
      onPress={() => onSeek(seconds)}
      hitSlop={12}
      style={styles.time}
      accessibilityRole="button"
      accessibilityLabel={`Play from ${label}`}
      testID="turn-time"
    >
      <Icon name="play" size={10} color="brandText" />
      <Text variant="caption" color="brandText" mono tabular>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * One transcript turn as a chat bubble: who spoke, when (tap to hear it), whether they were cut
 * off, and the text with search matches highlighted. AI turns carry the AI label (PRIN-12); the
 * text is masked like web.
 */
export const TurnBubble = memo(function TurnBubble({
  turn,
  active = false,
  query = '',
  onSeek,
  onLongPress,
}: {
  turn: Turn;
  /** The turn being heard right now. */
  active?: boolean;
  query?: string;
  onSeek?: (seconds: number) => void;
  /** Opens the turn's menu, e.g. "Ask Kora about this" (ASK-UX-04). */
  onLongPress?: (turn: Turn) => void;
}) {
  const styles = useStyles();
  const trailing = SIDE[turn.speaker] === 'trailing';
  const pieces = splitByMatch(maskPII(turn.text), query);

  return (
    <View
      style={[styles.wrap, trailing ? styles.trailing : styles.leading]}
      testID={active ? 'turn-active' : 'turn'}
      accessibilityState={{ selected: active }}
    >
      <View style={[styles.head, trailing && styles.headTrailing]}>
        <Text variant="caption" weight="semibold" color={LABEL_COLOR[turn.speaker]}>
          {SPEAKER_LABEL[turn.speaker]}
        </Text>
        {turn.speaker === 'ai' ? <ProvenanceLabel kind="ai" /> : null}
        {turn.atSeconds != null ? <TurnTime seconds={turn.atSeconds} onSeek={onSeek} /> : null}
        {turn.interrupted ? (
          <Text variant="caption" color="degraded">
            Cut off
          </Text>
        ) : null}
      </View>
      <Pressable
        onLongPress={onLongPress ? () => onLongPress(turn) : undefined}
        disabled={!onLongPress}
        accessibilityHint={onLongPress ? 'Long-press for more' : undefined}
        style={[styles.bubble, styles[BUBBLE_COLOR[turn.speaker]], active && styles.active]}
        testID="turn-bubble"
      >
        <Text variant="body">
          {pieces.map((piece, index) =>
            piece.match ? (
              <Text key={index} variant="body" style={styles.match}>
                {piece.text}
              </Text>
            ) : (
              piece.text
            ),
          )}
        </Text>
      </Pressable>
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  wrap: { gap: t.space.xs, marginHorizontal: t.sizes.gutter, marginBottom: t.space.md, maxWidth: '85%' },
  leading: { alignSelf: 'flex-start' },
  trailing: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, flexWrap: 'wrap' },
  headTrailing: { justifyContent: 'flex-end' },
  time: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  bubble: {
    paddingHorizontal: t.space.md,
    paddingVertical: t.space.sm,
    borderRadius: t.radius.card,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  surface: { backgroundColor: t.colors.surface },
  aiBg: { backgroundColor: t.colors.aiBg },
  sunken: { backgroundColor: t.colors.sunken },
  active: { borderColor: t.colors.brand },
  match: { backgroundColor: t.colors.selection },
}));
