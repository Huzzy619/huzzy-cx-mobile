import { memo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { maskPII } from '@/core/pii';
import { haptic } from '@/lib/haptics';
import { makeStyles } from '@/theme';
import { Badge, Icon, ProvenanceLabel, Text } from '@/ui';
import type { IconName } from '@/ui';

import type { TimelineItem } from '../api';
import { callStartMs, isHandoverStep, stepTime, stepTitle, toolBadge } from '../timeline';
import { hasResult } from '../tool-calls';
import { HandoverCheckDetails } from './HandoverCheckDetails';
import { ToolResult } from './ToolResult';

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

/** What opens under a step: a handover check's reasoning or what a tool returned; null for neither. */
function StepDetails({ item }: { item: TimelineItem }) {
  const payload = (item.payload ?? {}) as Record<string, unknown>;
  if (isHandoverStep(item)) return <HandoverCheckDetails payload={payload} callStartMs={callStartMs(item)} />;
  if (item.kind === 'tool' && hasResult(payload.result)) return <ToolResult result={payload.result} />;
  return null;
}

function hasStepDetails(item: TimelineItem): boolean {
  const payload = (item.payload ?? {}) as Record<string, unknown>;
  return isHandoverStep(item) || (item.kind === 'tool' && hasResult(payload.result));
}

/**
 * MOB-CMP-30: one moment of the conversation on the shared time axis, with its provenance.
 * Handover checks and tool steps open to their details; collapsed by default.
 */
export const TimelineRow = memo(function TimelineRow({ item, last }: { item: TimelineItem; last: boolean }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const expandable = hasStepDetails(item);
  const badge = item.kind === 'tool' ? toolBadge(item) : null;

  function toggle() {
    haptic.selection();
    setOpen((current) => !current);
  }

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
            {stepTime(item)}
          </Text>
          {item.provenance === 'ai' ? <ProvenanceLabel kind="ai" /> : null}
          {badge ? <Badge label={badge.label} tone={badge.tone} /> : null}
        </View>
        <Text variant="body">{maskPII(stepTitle(item))}</Text>
        {expandable ? (
          <Pressable
            onPress={toggle}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            testID="timeline-details-toggle"
          >
            <Text variant="footnote" color="brandText">
              {open ? 'Hide details' : 'Show details'}
            </Text>
          </Pressable>
        ) : null}
        {open ? <StepDetails item={item} /> : null}
      </View>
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
}));
