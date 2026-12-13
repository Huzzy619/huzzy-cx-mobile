import { View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

/**
 * Direction-aware delta (TOK-52): `betterWhen` says whether a rise is good. Lower escalation rate is an
 * improvement, so it passes `betterWhen="down"`.
 */
export function deltaTone(change: number, betterWhen: 'up' | 'down'): 'verified' | 'critical' | 'textMuted' {
  if (change === 0) return 'textMuted';
  const improved = betterWhen === 'up' ? change > 0 : change < 0;
  return improved ? 'verified' : 'critical';
}

export function Delta({
  change,
  betterWhen = 'up',
  unit = '%',
}: {
  change: number;
  betterWhen?: 'up' | 'down';
  unit?: string;
}) {
  const tone = deltaTone(change, betterWhen);
  const sign = change > 0 ? '+' : change < 0 ? '−' : '';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {change !== 0 ? <Icon name={change > 0 ? 'trendUp' : 'trendDown'} size={12} color={tone} /> : null}
      <Text variant="caption" weight="semibold" color={tone} tabular>
        {change === 0 ? 'No change' : `${sign}${Math.abs(change)}${unit}`}
      </Text>
    </View>
  );
}

export function Sparkline({
  points,
  width = 72,
  height = 24,
  tone = 'textSecondary',
}: {
  points: number[];
  width?: number;
  height?: number;
  tone?: 'textSecondary' | 'ai' | 'verified' | 'critical';
}) {
  const theme = useTheme();
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points
    .map((p, i) => `${(i / (points.length - 1)) * width},${height - ((p - min) / span) * (height - 2) - 1}`)
    .join(' ');
  return (
    <Svg width={width} height={height} accessible={false}>
      <Polyline points={coords} fill="none" stroke={theme.colors[tone]} strokeWidth={1.75} strokeLinejoin="round" />
    </Svg>
  );
}

/** MOB-CMP-16. Value first, label second, delta and trend for context. */
export function MetricTile({
  label,
  value,
  change,
  betterWhen,
  unit,
  trend,
  ai,
  testID,
}: {
  label: string;
  value: string;
  change?: number;
  betterWhen?: 'up' | 'down';
  /** The delta's unit: '%' (default), ' pts' for rates, '' for counts. */
  unit?: string;
  testID?: string;
  trend?: number[];
  /** AI fleet metrics carry the AI colour (TOK §2). */
  ai?: boolean;
}) {
  const styles = useStyles();
  return (
    <Card
      style={styles.tile}
      accessible
      accessibilityLabel={change != null ? `${label}: ${value}, change ${change}${unit ?? '%'}` : `${label}: ${value}`}
      testID={testID}
    >
      <Text variant="footnote" color={ai ? 'ai' : 'textMuted'} numberOfLines={1}>
        {label}
      </Text>
      <Text variant="metric" tabular numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <View style={styles.footer}>
        {change != null ? <Delta change={change} betterWhen={betterWhen} unit={unit} /> : <View />}
        {trend ? <Sparkline points={trend} tone={ai ? 'ai' : 'textSecondary'} /> : null}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  tile: { minWidth: 148, gap: t.space.xs, padding: t.space.md },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
}));
