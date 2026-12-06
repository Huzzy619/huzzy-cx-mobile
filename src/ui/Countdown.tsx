import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme';
import { Text } from '@/ui/Text';

/** Seconds left until `expiresAt` (never negative). Exported for tests. */
export function secondsLeft(expiresAt: number, now: number = Date.now()) {
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}

/** MOB-CMP-15. Ring + seconds; turns degraded under 10s. `total` is the offer's full window in seconds. */
export function Countdown({ expiresAt, total, size = 40 }: { expiresAt: number; total: number; size?: number }) {
  const theme = useTheme();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = secondsLeft(expiresAt, now);

  const stroke = 3;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = total > 0 ? left / total : 0;
  const urgent = left <= 10;
  const color = urgent ? theme.colors.degraded : theme.colors.textSecondary;

  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="timer"
      accessibilityLabel={`${left} seconds left`}
    >
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.colors.borderSoft} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          strokeLinecap="round"
        />
      </Svg>
      <Text variant="caption" weight="semibold" tabular color={urgent ? 'degraded' : 'textSecondary'}>
        {left}
      </Text>
    </View>
  );
}
