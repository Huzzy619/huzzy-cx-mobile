import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/lib/a11y';
import { useTheme } from '@/theme';

/** MOB-CMP-12. Shape-matched placeholder; pulses on the UI thread, still under Reduce Motion. */
export function Skeleton({
  width = '100%',
  height = 14,
  radius = 6,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
}) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
  }, [opacity, reduceMotion]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius, backgroundColor: theme.colors.skeleton }, animated]}
    />
  );
}

/** A list-row-shaped skeleton. */
export function SkeletonRow() {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: theme.space.md, padding: theme.sizes.gutter, alignItems: 'center' }}>
      <Skeleton width={36} height={36} radius={18} />
      <View style={{ flex: 1, gap: theme.space.sm }}>
        <Skeleton width="60%" />
        <Skeleton width="85%" height={12} />
      </View>
    </View>
  );
}
