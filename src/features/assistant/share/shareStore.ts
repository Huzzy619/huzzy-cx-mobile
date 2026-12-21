import { create } from 'zustand';

import { prefsStorage } from '@/lib/storage/kv';

import type { Frame } from './frameMath';

const INFORMED_KEY = 'kora.share.informed';

/** First use says where a picture goes (ASK-VOICE-69); after that it is asked once more only after a reinstall. */
export const hasBeenInformed = () => prefsStorage.getBoolean(INFORMED_KEY) === true;
export const markInformed = () => prefsStorage.set(INFORMED_KEY, true);

type ShareState = {
  /** The user is dragging a box over the screen under the sheet. */
  selecting: boolean;
  /** A photo waiting to go with the next message. */
  photo: Frame | null;
  error: string | null;
  beginSelecting: () => void;
  endSelecting: () => void;
  setPhoto: (photo: Frame | null) => void;
  setError: (error: string | null) => void;
  /** The pictures for the message being sent. A photo is sent once and then forgotten. */
  takeForMessage: () => Frame[];
  /** True while a picture is waiting, so a spoken yes is not enough to approve (ASK-VOICE-44). */
  hasFrame: () => boolean;
};

export const useShareStore = create<ShareState>((set, get) => ({
  selecting: false,
  photo: null,
  error: null,
  beginSelecting: () => set({ selecting: true, error: null }),
  endSelecting: () => set({ selecting: false }),
  setPhoto: (photo) => set({ photo, error: null }),
  setError: (error) => set({ error }),
  takeForMessage: () => {
    const { photo } = get();
    set({ photo: null });
    return photo ? [photo] : [];
  },
  hasFrame: () => get().photo !== null,
}));
