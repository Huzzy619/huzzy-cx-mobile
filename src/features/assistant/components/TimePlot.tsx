import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';

import { makeStyles, useTheme, type Theme } from '@/theme';
import { Text } from '@/ui/Text';

import type { ChartProps } from '../catalog/schema';

/**
 * A line or stacked columns over time, for Ask Kora's charts: a scale on the left, a point for each
 * value, dates along the bottom, and the exact figures of the day under your finger. Until you touch it,
 * a single line shows its highest value. The web has the same drawing in time-plot.tsx.
 */

const HEIGHT = 140;
/** Room above the top line for a point. */
const PAD = 6;
/** More points than this and only the touched one is drawn. */
const MAX_DOTS = 40;
const MAX_DATES = 4;
const DATE_WIDTH = 60;

export function seriesColors(theme: Theme): string[] {
  return [theme.colors.brand, theme.colors.info, theme.colors.ai, theme.colors.verified];
}

export function formatValue(value: number | null | undefined, unit?: string) {
  if (value == null) return '—';
  const text = Number.isInteger(value) ? value.toLocaleString() : value.toFixed(1);
  return unit === '%' ? `${text}%` : text;
}

/** Round steps from 0 to just above `max`: 16 gives 0, 5, 10, 15, 20. */
export function scale(max: number): number[] {
  const rough = Math.max(max, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const nice = [1, 2, 5, 10].find((n) => n * power >= rough) ?? 10;
  const step = Math.max(1, nice * power);
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

/** Up to `MAX_DATES` positions, evenly spread, first and last included. */
export function dateMarks(count: number): number[] {
  const marks = Math.min(count, MAX_DATES);
  if (marks <= 1) return count ? [0] : [];
  return Array.from({ length: marks }, (_, i) => Math.round((i * (count - 1)) / (marks - 1)));
}

/** Runs of indexes with a value: a line has a gap where a value is missing. */
export function segments(values: (number | null)[]): number[][] {
  const runs: number[][] = [];
  let run: number[] = [];
  values.forEach((value, index) => {
    if (value == null) {
      if (run.length) runs.push(run);
      run = [];
    } else {
      run.push(index);
    }
  });
  if (run.length) runs.push(run);
  return runs;
}

export function TimePlot({ kind, series, unit }: Pick<ChartProps, 'kind' | 'series' | 'unit'>) {
  const theme = useTheme();
  const styles = useStyles();
  const colors = seriesColors(theme);
  const [width, setWidth] = useState(0);
  const [touched, setTouched] = useState<number | null>(null);

  const labels = series[0]?.points.map((point) => point.x) ?? [];
  const heights = labels.map((_, index) => {
    const values = series.map((line) => line.points[index]?.y ?? 0);
    return kind === 'stacked' ? values.reduce((sum, value) => sum + value, 0) : Math.max(0, ...values);
  });
  const ticks = scale(Math.max(0, ...heights));
  const top = ticks[ticks.length - 1];
  const slot = width / Math.max(1, labels.length);
  const x = (index: number) => slot * (index + 0.5);
  const y = (value: number) => HEIGHT - PAD - (value / top) * (HEIGHT - 2 * PAD);

  const highest = heights.indexOf(Math.max(...heights));
  const shown = touched ?? (series.length === 1 && heights[highest] > 0 ? highest : null);
  const touch = (at: number) => slot > 0 && setTouched(Math.min(labels.length - 1, Math.max(0, Math.floor(at / slot))));

  return (
    <View>
      <Text variant="caption" color="textMuted" testID="kora-chart-reading">
        {shown === null
          ? 'Touch the chart for a day’s figures'
          : `${touched === null ? 'Highest: ' : ''}${labels[shown]} · ${series
              .map((line) => `${line.name} ${formatValue(line.points[shown]?.y, unit)}`)
              .join(' · ')}`}
      </Text>
      <View style={styles.plot}>
        <View style={styles.scale}>
          {ticks.map((tick) => (
            <Text key={tick} variant="caption" color="textMuted" tabular style={[styles.tick, { top: y(tick) - 8 }]}>
              {formatValue(tick, unit)}
            </Text>
          ))}
        </View>
        <View
          style={styles.area}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onResponderGrant={(event) => touch(event.nativeEvent.locationX)}
          onResponderMove={(event) => touch(event.nativeEvent.locationX)}
          testID="kora-chart-plot"
        >
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            {ticks.map((tick) => (
              <Line key={tick} x1={0} x2={width} y1={y(tick)} y2={y(tick)} stroke={theme.colors.border} />
            ))}
            {touched === null ? null : (
              <Line x1={x(touched)} x2={x(touched)} y1={0} y2={HEIGHT} stroke={theme.colors.textMuted} />
            )}
            {kind === 'stacked'
              ? labels.map((label, index) => {
                  let base = 0;
                  return series.map((line, lineIndex) => {
                    const from = base;
                    base += line.points[index]?.y ?? 0;
                    return (
                      <Rect
                        key={`${line.name}-${label}`}
                        x={slot * index + slot * 0.15}
                        y={y(base)}
                        width={slot * 0.7}
                        height={y(from) - y(base)}
                        fill={colors[lineIndex % colors.length]}
                        stroke={theme.colors.surface}
                      />
                    );
                  });
                })
              : series.map((line, lineIndex) => (
                  <Series
                    key={line.name}
                    values={line.points.map((point) => point.y)}
                    color={colors[lineIndex % colors.length]}
                    shown={shown}
                    x={x}
                    y={y}
                  />
                ))}
          </Svg>
          <View style={styles.dates}>
            {dateMarks(labels.length).map((index) => (
              <Text
                key={index}
                variant="caption"
                color="textMuted"
                align="center"
                numberOfLines={1}
                style={[styles.date, { left: x(index) - DATE_WIDTH / 2 }]}
              >
                {labels[index]}
              </Text>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

function Series({
  values,
  color,
  shown,
  x,
  y,
}: {
  values: (number | null)[];
  color: string;
  shown: number | null;
  x: (index: number) => number;
  y: (value: number) => number;
}) {
  return (
    <>
      {segments(values).map((run) => (
        <Polyline
          key={run[0]}
          points={run.map((index) => `${x(index)},${y(values[index] ?? 0)}`).join(' ')}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      ))}
      {values.map((value, index) =>
        value == null || (values.length > MAX_DOTS && index !== shown) ? null : (
          <Circle key={index} cx={x(index)} cy={y(value)} r={index === shown ? 5 : 2.5} fill={color} />
        ),
      )}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  plot: { flexDirection: 'row', gap: t.space.sm, marginTop: t.space.sm },
  scale: { width: 36, height: HEIGHT },
  tick: { position: 'absolute', right: 0 },
  area: { flex: 1 },
  dates: { height: 20, marginTop: 4 },
  date: { position: 'absolute', width: DATE_WIDTH },
}));
