import { create } from 'zustand';

/**
 * Whether a customer call is ringing or live. The call feature writes it (through the app layout) and
 * other features read it, since features don't import each other. Voice mode uses it: a call and voice
 * mode can't share the microphone (ASK-VOICE-90).
 */
export const useCallBusy = create<{ busy: boolean; set: (busy: boolean) => void }>((set) => ({
  busy: false,
  set: (busy) => set({ busy }),
}));
