import * as Crypto from 'expo-crypto';
import { create } from 'zustand';

/**
 * The open Ask Kora conversation and the composer's draft. The sheet and the Ask tab share them, so the
 * conversation follows the user between the two.
 */
type AskState = {
  threadId: string;
  draft: string;
  newThread: () => void;
  selectThread: (id: string) => void;
  setDraft: (draft: string) => void;
};

export const useAskStore = create<AskState>((set) => ({
  threadId: Crypto.randomUUID(),
  draft: '',
  newThread: () => set({ threadId: Crypto.randomUUID(), draft: '' }),
  selectThread: (threadId) => set({ threadId }),
  setDraft: (draft) => set({ draft }),
}));
