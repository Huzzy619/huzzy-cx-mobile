import { memo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { maskPII } from '@/core/pii';
import { makeStyles } from '@/theme';
import { Badge, Icon, ProvenanceLabel, Text } from '@/ui';
import type { IconName } from '@/ui';

import { offsetLabel, SPEAKER_LABEL, type TimelineItem, type Turn } from '../api';

const KIND_ICON: Record<TimelineItem['kind'], IconName> = {
  started: 'voice',
  answered: 'check',
  ai: 'ai',
  tool: 'tools',
  offered: 'person',
  accepted: 'person',
  declined: 'close',
  event: 'info',
  intervention: 'eye',
  ended: 'endCall',
};

/** Tool results are summaries, already redacted server-side; still masked for display. */
function resultText(payload: Record<string, unknown>): string | null {
  const result = payload.result;
  if (result == null || (typeof result === 'object' && Object.keys(result).length === 0)) return null;
  const text = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
  return maskPII(text).slice(0, 1200);
}

/** MOB-CMP-30: one moment of the conversation on the shared time axis, with its provenance. */
export const TimelineRow = memo(function TimelineRow({ item, last }: { item: TimelineItem; last: boolean }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const payload = (item.payload ?? {}) as Record<string, unknown>;
  const result = item.kind === 'tool' ? resultText(payload) : null;
  const tone =
    item.provenance === 'failed' ? 'critical' : item.provenance === 'verified' ? 'verified' : ('neutral' as const);

  return (
    <View style={styles.row}>
      <View style={styles.rail}>
        <View style={[styles.dot, item.kind === 'ai' && styles.dotAi]}>
          <Icon name={KIND_ICON[item.kind]} size={12} color={item.kind === 'ai' ? 'ai' : 'textMuted'} />
        </View>
        {last ? null : <View style={styles.line} />}
      </View>
      <View style={styles.body}>
        <View style={styles.head}>
          <Text variant="caption" color="textMuted" mono tabular>
            {offsetLabel(item.at_ms)}
          </Text>
          {item.provenance === 'ai' ? <ProvenanceLabel kind="ai" /> : null}
          {item.kind === 'tool' ? (
            <Badge
              label={item.provenance === 'failed' ? 'Failed' : item.provenance === 'verified' ? 'Done' : 'Pending'}
              tone={tone}
            />
          ) : null}
        </View>
        <Text variant="body">{maskPII(item.text)}</Text>
        {result ? (
          <Pressable
            onPress={() => setOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={open ? 'Hide tool result' : 'Show tool result'}
          >
            <Text variant="footnote" color="brandText">
              {open ? 'Hide result' : 'Show result'}
            </Text>
          </Pressable>
        ) : null}
        {open && result ? (
          <View style={styles.code}>
            <Text variant="caption" mono selectable={false}>
              {result}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
});

/** One transcript turn. AI turns carry the AI label (PRIN-12); text is masked like web. */
export const TurnRow = memo(function TurnRow({ turn }: { turn: Turn }) {
  const styles = useStyles();
  const customer = turn.speaker === 'customer';
  return (
    <View style={[styles.turn, customer ? styles.turnCustomer : styles.turnOther]}>
      <View style={styles.head}>
        <Text variant="caption" weight="medium" color={turn.speaker === 'ai' ? 'ai' : 'textSecondary'}>
          {SPEAKER_LABEL[turn.speaker]}
        </Text>
        {turn.speaker === 'ai' ? <ProvenanceLabel kind="ai" /> : null}
      </View>
      <Text variant="body">{maskPII(turn.text)}</Text>
    </View>
  );
});

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: t.space.md, paddingHorizontal: t.sizes.gutter },
  rail: { width: 24, alignItems: 'center' },
  dot: {
    width: 24,
    height: 24,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.sunken,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotAi: { backgroundColor: t.colors.aiBg },
  line: { flex: 1, width: 1, backgroundColor: t.colors.borderSoft, marginVertical: t.space.xxs },
  body: { flex: 1, gap: t.space.xs, paddingBottom: t.space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  code: { padding: t.space.sm, borderRadius: t.radius.control, backgroundColor: t.colors.sunken },
  turn: {
    marginHorizontal: t.sizes.gutter,
    marginBottom: t.space.md,
    padding: t.space.md,
    borderRadius: t.radius.card,
    gap: t.space.xs,
  },
  turnCustomer: { backgroundColor: t.colors.surface, marginRight: t.space.huge },
  turnOther: { backgroundColor: t.colors.sunken, marginLeft: t.space.huge },
}));
