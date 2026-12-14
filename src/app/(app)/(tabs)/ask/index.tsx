import { SafeAreaView } from 'react-native-safe-area-context';

import { AskKoraScreen } from '@/features/assistant';
import { useTheme } from '@/theme';

/** The Ask tab for supervisors, admins and owners (ASK-UX-05, navigation.md). */
export default function AskTab() {
  const theme = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.canvas }} edges={['top']}>
      <AskKoraScreen />
    </SafeAreaView>
  );
}
