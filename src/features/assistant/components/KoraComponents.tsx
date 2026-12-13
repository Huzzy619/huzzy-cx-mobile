import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Polyline, Rect } from 'react-native-svg';

import { makeStyles, useTheme, type Theme } from '@/theme';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

import type { ChartProps, DataTableProps, MetricCardProps, StackProps } from '../catalog/schema';

/**
 * Native versions of the Ask Kora catalog components (ASK-UI, AK00). Their props come from the shared
 * catalog schema, so the agent can fill them in; the web has the same four in kora-components.tsx.
 */

export function Stack({ gap = 'md', children }: StackProps & { children?: ReactNode }) {
  const theme = useTheme();
  const size = { sm: theme.space.sm, md: theme.space.md, lg: theme.space.lg }[gap];
  return <View style={{ gap: size }}>{children}</View>;
}

const TREND_TONE = { up: 'verified', down: 'critical', flat: 'textMuted' } as const;

export function MetricCard({ label, value, delta, trend, caption }: MetricCardProps) {
  const styles = useStyles();
  const description = [label, value, delta, caption].filter(Boolean).join(', ');
  return (
    <Card style={styles.card} accessible accessibilityLabel={description} testID="kora-metric-card">
      <Text variant="footnote" color="textMuted" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="metric" tabular numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {delta || caption ? (
        <View style={styles.row}>
          {delta ? (
            <Text variant="caption" weight="semibold" color={TREND_TONE[trend ?? 'flat']} tabular>
              {delta}
            </Text>
          ) : null}
          {caption ? (
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {caption}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const CHART_WIDTH = 300;
const CHART_HEIGHT = 120;

function seriesColors(theme: Theme): string[] {
  return [theme.colors.brand, theme.colors.ai, theme.colors.info, theme.colors.verified];
}

/** A screen reader hears the values, not the drawing (the web adds a hidden table). */
function describeChart({ title, unit, series }: ChartProps): string {
  const values = series.map(
    (line) => `${line.name}: ${line.points.map((point) => `${point.x} ${point.y}`).join(', ')}`,
  );
  return [title, unit ? `in ${unit}` : null, ...values].filter(Boolean).join('. ');
}

export function Chart(props: ChartProps) {
  const { title, kind, series } = props;
  const theme = useTheme();
  const styles = useStyles();
  const colors = seriesColors(theme);
  const max = Math.max(1, ...series.flatMap((line) => line.points.map((point) => point.y)));
  const count = Math.max(1, ...series.map((line) => line.points.length));
  const y = (value: number) => CHART_HEIGHT - (value / max) * (CHART_HEIGHT - 4) - 2;
  const slot = CHART_WIDTH / count;

  return (
    <Card style={styles.card} accessible accessibilityLabel={describeChart(props)} testID="kora-chart">
      <Text variant="title">{title}</Text>
      <Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
        {series.map((line, lineIndex) => {
          const color = colors[lineIndex % colors.length];
          if (kind === 'line') {
            const points = line.points.map((point, index) => `${slot * index + slot / 2},${y(point.y)}`).join(' ');
            return <Polyline key={line.name} points={points} fill="none" stroke={color} strokeWidth={2} />;
          }
          const barWidth = (slot * 0.7) / series.length;
          return line.points.map((point, index) => (
            <Rect
              key={`${line.name}-${point.x}`}
              x={slot * index + slot * 0.15 + barWidth * lineIndex}
              y={y(point.y)}
              width={barWidth}
              height={CHART_HEIGHT - y(point.y)}
              fill={color}
            />
          ));
        })}
      </Svg>
      {series.length > 1 ? (
        <View style={styles.row}>
          {series.map((line, index) => (
            <Text key={line.name} variant="caption" style={{ color: colors[index % colors.length] }}>
              {line.name}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

export function DataTable({ title, columns, rows }: DataTableProps) {
  const styles = useStyles();
  return (
    <Card style={styles.card} testID="kora-data-table">
      {title ? <Text variant="title">{title}</Text> : null}
      <View style={styles.tableRow} accessibilityRole="header">
        {columns.map((column) => (
          <Text
            key={column.key}
            variant="caption"
            weight="semibold"
            color="textMuted"
            align={column.align === 'end' ? 'right' : 'left'}
            style={styles.cell}
          >
            {column.label}
          </Text>
        ))}
      </View>
      {rows.map((row, index) => (
        <View key={index} style={styles.tableRow}>
          {columns.map((column) => (
            <Text
              key={column.key}
              variant="footnote"
              tabular
              align={column.align === 'end' ? 'right' : 'left'}
              style={styles.cell}
            >
              {row[column.key] == null ? '' : String(row[column.key])}
            </Text>
          ))}
        </View>
      ))}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.sm, padding: t.space.md },
  row: { flexDirection: 'row', gap: t.space.sm, alignItems: 'center', flexWrap: 'wrap' },
  tableRow: {
    flexDirection: 'row',
    gap: t.space.sm,
    paddingVertical: t.space.xs,
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  cell: { flex: 1 },
}));
