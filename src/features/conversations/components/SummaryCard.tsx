import { View } from 'react-native';

import { humanize } from '@/core/format';
import { maskPII } from '@/core/pii';
import { makeStyles } from '@/theme';
import { ProvenanceLabel, StatusBadge, Text } from '@/ui';

import type { Summary } from '../api';

export function SummaryCard({ summary }: { summary: Summary }) {
  const styles = useStyles();
  const fields: [string, string][] = [
    ['Intent', summary.primary_intent],
    ['Category', summary.issue_category],
    ['Suggested outcome', summary.disposition_draft],
  ].filter((f): f is [string, string] => Boolean(f[1]));
  return (
    <View style={styles.card} testID="replay-summary">
      <View style={styles.cardTop}>
        <ProvenanceLabel kind="ai" />
        {summary.review_status ? <StatusBadge status={summary.review_status} /> : null}
      </View>
      <Text variant="body">{maskPII(summary.executive_summary || summary.summary)}</Text>
      {fields.map(([label, value]) => (
        <View key={label} style={styles.field}>
          <Text variant="caption" color="textMuted">
            {label}
          </Text>
          <Text variant="body">{humanize(value)}</Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.lg, borderRadius: t.radius.card, backgroundColor: t.colors.surface },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  field: { gap: t.space.xxs },
}));
