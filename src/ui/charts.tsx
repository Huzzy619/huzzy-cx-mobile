import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { makeStyles, useTheme, type Theme } from '@/theme';
import { Text } from '@/ui/Text';

import { arcPath, describeTrend, describeValues, donutArcs, shares } from './chart-math';

type Tone = 'brand' | 'ai' | 'verified' | 'degraded' | 'critical' | 'textSecondary';

const colorOf = (theme: Theme, tone: Tone) => (tone === 'brand' ? theme.colors.brand : theme.colors[tone]);

/** Labelled horizontal bars, largest first is the caller's job: usage by channel, reasons. */
export function BarList({
  items,
  tone = 'brand',
  empty = 'Nothing in this period.',
  testID,
}: {
  items: { key: string; label: string; value: number; display?: string }[];
  tone?: Tone;
  empty?: string;
  testID?: string;
}) {
  const styles = useStyles();
  const theme = useTheme();
  if (items.length === 0) {
    return (
      <Text variant="footnote" color="textMuted" testID={testID}>
        {empty}
      </Text>
    );
  }
  const widths = shares(items.map((item) => item.value));
  return (
    <View
      style={styles.bars}
      accessible
      accessibilityLabel={describeValues(items.map((i) => ({ label: i.label, value: i.display ?? i.value })))}
      testID={testID}
    >
      {items.map((item, index) => (
        <View key={item.key} style={styles.barRow}>
          <View style={styles.barHead}>
            <Text variant="footnote" numberOfLines={1} style={styles.flex}>
              {item.label}
            </Text>
            <Text variant="footnote" weight="semibold" tabular>
              {item.display ?? String(item.value)}
            </Text>
          </View>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${Math.max(widths[index] * 100, 2)}%`, backgroundColor: colorOf(theme, tone) },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Single-series columns over time (conversations per day). */
export function Columns({
  label,
  points,
  height = 72,
  tone = 'brand',
}: {
  label: string;
  points: number[];
  height?: number;
  tone?: Tone;
}) {
  const theme = useTheme();
  const styles = useStyles();
  if (points.length === 0) {
    return (
      <Text variant="footnote" color="textMuted">
        No data yet.
      </Text>
    );
  }
  const heights = shares(points);
  const gap = 2;
  return (
    <View accessible accessibilityLabel={describeTrend(label, points)} style={styles.columns}>
      <Svg width="100%" height={height} viewBox={`0 0 ${points.length * 10} ${height}`} preserveAspectRatio="none">
        {heights.map((share, index) => {
          const h = Math.max(share * height, share > 0 ? 2 : 1);
          return (
            <Rect
              key={index}
              x={index * 10 + gap / 2}
              y={height - h}
              width={10 - gap}
              height={h}
              rx={1.5}
              fill={share > 0 ? colorOf(theme, tone) : theme.colors.border}
            />
          );
        })}
      </Svg>
    </View>
  );
}

/** Parts of a whole, with a legend that carries the numbers (colour is never the only cue). */
export function Donut({
  parts,
  size = 96,
  label,
}: {
  parts: { key: string; label: string; value: number; tone: Tone }[];
  size?: number;
  label: string;
}) {
  const theme = useTheme();
  const styles = useStyles();
  const arcs = donutArcs(parts.map((part) => part.value));
  const stroke = size * 0.14;
  const r = (size - stroke) / 2;
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <View
      style={styles.donut}
      accessible
      accessibilityLabel={`${label}: ${describeValues(parts.map((p) => ({ label: p.label, value: p.value })))}`}
    >
      <Svg width={size} height={size}>
        <Path
          d={arcPath(size / 2, size / 2, r, { start: 0, end: 1 })}
          stroke={theme.colors.border}
          strokeWidth={stroke}
          fill="none"
        />
        {total > 0
          ? parts.map((part, index) => (
              <Path
                key={part.key}
                d={arcPath(size / 2, size / 2, r, arcs[index])}
                stroke={colorOf(theme, part.tone)}
                strokeWidth={stroke}
                fill="none"
              />
            ))
          : null}
      </Svg>
      <View style={styles.legend}>
        {parts.map((part) => (
          <View key={part.key} style={styles.legendRow}>
            <View style={[styles.swatch, { backgroundColor: colorOf(theme, part.tone) }]} />
            <Text variant="footnote" style={styles.flex}>
              {part.label}
            </Text>
            <Text variant="footnote" weight="semibold" tabular>
              {String(part.value)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  bars: { gap: t.space.md },
  barRow: { gap: t.space.xxs },
  barHead: { flexDirection: 'row', gap: t.space.sm },
  track: { height: 6, borderRadius: 3, backgroundColor: t.colors.sunken, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  columns: { width: '100%' },
  donut: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  legend: { flex: 1, gap: t.space.xs },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  swatch: { width: 10, height: 10, borderRadius: 5 },
}));
