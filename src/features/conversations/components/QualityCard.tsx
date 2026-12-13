import { View } from 'react-native';

import { humanize } from '@/core/format';
import { makeStyles } from '@/theme';
import { ProvenanceLabel, StatusBadge, Text } from '@/ui';

import type { Evaluation } from '../api';

/** A criterion is scored either as a plain number or as `{score}`. Exported for tests. */
export function criterionScore(value: unknown): string {
  if (typeof value === 'number') return String(Math.round(value));
  if (typeof value === 'object' && value && 'score' in value) return String(value.score);
  return '—';
}

export function QualityCard({ evaluation }: { evaluation: Evaluation }) {
  const styles = useStyles();
  const breakdown = Object.entries(evaluation.score_breakdown ?? {});
  return (
    <View style={styles.card} testID="replay-quality">
      <View style={styles.cardTop}>
        <Text variant="title" tabular>
          {evaluation.total_score != null ? `${Math.round(evaluation.total_score)}` : '—'}
        </Text>
        <ProvenanceLabel kind="ai" />
        <StatusBadge status={evaluation.status} />
      </View>
      {breakdown.map(([criterion, value]) => (
        <View key={criterion} style={styles.cardTop}>
          <Text variant="body" style={styles.flex}>
            {humanize(criterion)}
          </Text>
          <Text variant="body" tabular>
            {criterionScore(value)}
          </Text>
        </View>
      ))}
      {evaluation.agent_ack && evaluation.agent_ack !== 'none' ? (
        <Text variant="footnote" color="textMuted">
          {`Agent ${humanize(evaluation.agent_ack).toLowerCase()}`}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.lg, borderRadius: t.radius.card, backgroundColor: t.colors.surface },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  flex: { flex: 1 },
}));
