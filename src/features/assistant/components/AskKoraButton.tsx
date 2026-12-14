import { useRouter } from 'expo-router';

import { IconButton } from '@/ui/Button';

import { usePageContextStore } from '../pageContext';
import { track } from '../track';

/** The Ask Kora button in every tab's header: opens the conversation sheet (ASK-UX-05). */
export function AskKoraButton() {
  const router = useRouter();
  return (
    <IconButton
      icon="ai"
      color="brandText"
      accessibilityLabel="Ask Kora"
      onPress={() => {
        track('assistant_opened', { entry: 'dock', page: usePageContextStore.getState().page });
        router.push('/ask-sheet');
      }}
      testID="ask-kora-button"
    />
  );
}
