import { useEffect } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AskKoraScreen, useAskStore } from '@/features/assistant';
import { useTheme } from '@/theme';

/** The Ask tab for supervisors, admins and owners (ASK-UX-05, navigation.md). A plan push opens its
 * conversation here (`?thread=`, AK07). */
export default function AskTab() {
  const theme = useTheme();
  const { thread } = useLocalSearchParams<{ thread?: string }>();
  const selectThread = useAskStore((state) => state.selectThread);
  useEffect(() => {
    if (thread) selectThread(thread);
  }, [thread, selectThread]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.canvas }} edges={['top']}>
      <AskKoraScreen />
    </SafeAreaView>
  );
}
