import { useRouter } from 'expo-router';

import { haptic } from '@/lib/haptics';

import { useAskStore } from './askStore';
import { usePageContextStore, type PageEntity, type Selection } from './pageContext';
import { track } from './track';

/**
 * Long-press "Ask Kora about this" (ASK-UX-05, ASK-CTX-11): pins the record as context, puts a first
 * question in the composer without sending it, and opens the sheet. A long-pressed transcript line comes
 * with it as a selection chip (ASK-UX-04).
 */
export function useAskAbout() {
  const router = useRouter();
  return (entity: PageEntity, question: string, selection: Selection | null = null) => {
    const context = usePageContextStore.getState();
    context.pin(entity);
    context.select(selection);
    context.setContextOff(false);
    useAskStore.getState().setDraft(question);
    haptic.selection();
    track('assistant_opened', { entry: 'long_press', page: context.page });
    router.push('/ask-sheet');
  };
}

export const ASK_ABOUT_LABEL = 'Ask Kora about this';
