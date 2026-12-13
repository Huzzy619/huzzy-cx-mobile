import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/theme';
import { SkeletonRow } from '@/ui';

export function ReplayLoading() {
  const theme = useTheme();
  return (
    <View testID="state-loading" style={{ paddingVertical: theme.space.md }}>
      <SkeletonRow />
      <SkeletonRow />
      <ActivityIndicator color={theme.colors.textMuted} />
    </View>
  );
}
