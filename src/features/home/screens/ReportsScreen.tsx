import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatDuration } from '@/core/format';
import { openOnWeb } from '@/lib/web';
import { makeStyles } from '@/theme';
import { BarList, Button, Card, Columns, Delta, Donut, plottable, Screen, SegmentedControl, Text } from '@/ui';

import { useReports, type Period } from '../api';
import { outcomeParts, PERIODS, pct } from '../model';
import { SavedAnswers, usePageContext } from '@/features/assistant';

/**
 * Reports at a glance (M11): volume, AI resolution, escalation reasons, handle time and quality.
 * Exports and drill-downs stay on the web.
 */
export function ReportsScreen() {
  const styles = useStyles();
  const [period, setPeriod] = useState<Period>('7d');
  const reports = useReports(period);
  usePageContext('reports', { visible: { period }, summary: PERIODS.find((p) => p.value === period)?.label });

  return (
    <>
      <Stack.Screen options={{ title: 'Reports' }} />
      <Screen query={reports}>
        {({ fleet, reasons }) => (
          <View style={styles.content}>
            <SegmentedControl segments={PERIODS} value={period} onChange={setPeriod} />

            <ReportCard
              title="Volume"
              value={fleet.conversations.toLocaleString()}
              change={fleet.delta?.conversations}
              unit=""
            >
              <Columns label="Conversations" points={plottable(fleet.series?.conversations)} />
            </ReportCard>

            <ReportCard
              title="AI resolution"
              value={pct(fleet.ai_resolved_rate)}
              change={fleet.delta?.ai_resolved_rate}
              unit=" pts"
              ai
            >
              <Donut label="How conversations finished" parts={outcomeParts(fleet)} />
            </ReportCard>

            <ReportCard
              title="Escalation reasons"
              value={pct(fleet.escalated_rate)}
              change={fleet.delta?.escalated_rate}
              unit=" pts"
              betterWhen="down"
            >
              <BarList
                items={(reasons ?? []).map((row) => ({ key: row.key, label: row.label, value: row.count }))}
                empty="No escalations in this period."
                testID="reports-reasons"
              />
            </ReportCard>

            <ReportCard
              title="Average handle time"
              value={formatDuration(fleet.avg_handle_seconds)}
              change={fleet.delta?.avg_handle_seconds}
              unit="s"
              betterWhen="down"
            />

            <ReportCard
              title="Quality score"
              value={fleet.quality_score != null ? `${Math.round(fleet.quality_score)}%` : '—'}
              note={
                fleet.quality_score != null
                  ? 'Average of graded conversations.'
                  : 'No graded conversations in this period. CSAT surveys aren’t collected yet.'
              }
            />

            <SavedAnswers />

            <Button title="Full reports on web" variant="ghost" onPress={() => openOnWeb('/app/reports')} />
          </View>
        )}
      </Screen>
    </>
  );
}

function ReportCard({
  title,
  value,
  change,
  unit = '',
  betterWhen = 'up',
  ai,
  note,
  children,
}: {
  title: string;
  value: string;
  change?: number | null;
  unit?: string;
  betterWhen?: 'up' | 'down';
  ai?: boolean;
  note?: string;
  children?: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <Card style={styles.card} testID={`report-${title.toLowerCase().replace(/ /g, '-')}`}>
      <Text variant="footnote" color={ai ? 'ai' : 'textMuted'}>
        {title}
      </Text>
      <View style={styles.row}>
        <Text variant="metric" tabular>
          {value}
        </Text>
        {change != null ? <Delta change={Math.round(change * 10) / 10} betterWhen={betterWhen} unit={unit} /> : null}
      </View>
      {note ? (
        <Text variant="footnote" color="textMuted">
          {note}
        </Text>
      ) : null}
      {children}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  content: { padding: t.sizes.gutter, gap: t.space.lg },
  card: { gap: t.space.sm, padding: t.space.lg },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: t.space.sm },
}));
