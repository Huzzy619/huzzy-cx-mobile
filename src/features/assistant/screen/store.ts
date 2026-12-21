/**
 * What the screen on show declares, and what Kora and the user are doing with it (AK21). Screens publish through
 * `useKoraAction` and `useKoraForm`; the tools, the confirm strip and the highlight read from here.
 */
import { create } from 'zustand';

import { api } from '@/api';

import { auditScreenAction } from './audit';
import { Operator, type ActionEntry, type Confirm, type FormEntry, type UndoOffer } from './operate';
import { inUserTurn } from './turn';

type ScreenState = {
  actions: Record<string, ActionEntry>;
  forms: Record<string, FormEntry>;
  confirm: Confirm | null;
  offer: UndoOffer | null;
  /** Screen keys to highlight now (a field Kora filled, or a control it hands over). */
  highlighted: string[];
  /** The organisation wants a plan, not a question, for changes others see. */
  sharedNeedsPlan: boolean;
  /** The screen on show, for the audit line. */
  page: string;
  /** Sends a message to Kora as the user, for a tap on Save (set by the chat). */
  sender: ((text: string) => boolean) | null;
};

export const useScreenStore = create<ScreenState>(() => ({
  actions: {},
  forms: {},
  confirm: null,
  offer: null,
  highlighted: [],
  sharedNeedsPlan: false,
  page: '',
  sender: null,
}));

export function registerAction(entry: ActionEntry) {
  useScreenStore.setState((state) => ({ actions: { ...state.actions, [entry.id]: entry } }));
}

export function unregisterAction(id: string) {
  useScreenStore.setState((state) => {
    const { [id]: _gone, ...rest } = state.actions;
    return { actions: rest };
  });
}

export function registerForm(entry: FormEntry) {
  useScreenStore.setState((state) => ({ forms: { ...state.forms, [entry.id]: entry } }));
}

export function unregisterForm(id: string) {
  useScreenStore.setState((state) => {
    const { [id]: _gone, ...rest } = state.forms;
    // A question about a form that left the screen is no longer asked.
    const confirm = state.confirm?.kind === 'form' && state.confirm.id === id ? null : state.confirm;
    return { forms: rest, confirm };
  });
}

let highlightClear: ReturnType<typeof setTimeout> | undefined;
const HIGHLIGHT_MS = 8000;

/** The one operator for the app. It reads the screen and the turn live. */
export const operator = new Operator({
  registry: () => ({ actions: useScreenStore.getState().actions, forms: useScreenStore.getState().forms }),
  userTurn: inUserTurn,
  sharedNeedsPlan: () => useScreenStore.getState().sharedNeedsPlan,
  highlight: (keys) => {
    useScreenStore.setState({ highlighted: keys });
    clearTimeout(highlightClear);
    highlightClear = setTimeout(() => useScreenStore.setState({ highlighted: [] }), HIGHLIGHT_MS);
  },
  confirm: (confirm) => useScreenStore.setState({ confirm }),
  undoOffer: (offer) => useScreenStore.setState({ offer }),
  audit: (entry) => auditScreenAction(entry, useScreenStore.getState().page),
});

/** Whether this organisation wants a plan for changes others see (AssistantSettings). */
export async function loadScreenSettings() {
  try {
    const { data } = await api.GET('/api/v1/{organisation_id}/assistant/settings');
    useScreenStore.setState({ sharedNeedsPlan: Boolean(data?.confirm_shared_with_plan) });
  } catch {
    // Without the setting, the stricter answer stands: ask, and the server still authorises.
  }
}

/** True while Kora has this control or field highlighted. */
export function useKoraHighlight(key: string): boolean {
  return useScreenStore((state) => state.highlighted.includes(key));
}
