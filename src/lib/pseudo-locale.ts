import { DevSettings, I18nManager } from 'react-native';
import { create } from 'zustand';

/**
 * Localisation checks for development builds (M13). Most copy is still written inline in
 * English, so instead of a second dictionary these work at draw time:
 *
 * - Pseudo-locale: every string drawn by our Text is accented and made 40% longer, so clipped
 *   labels and hard-coded widths show up before a real translation does.
 * - Right-to-left: lays the whole app out mirrored, as for Arabic. Needs a reload.
 */

const PLAIN = 'aeioucnyAEIOUCNY';
const ACCENTED = 'áéíóúçñýÁÉÍÓÚÇÑÝ';

/**
 * "Accept" → "[Áççépt ~]": accented and bracketed, then padded so it is at least 40% longer
 * (the brackets and space count). Clipping shows as a missing "]".
 */
export function pseudoLocalize(text: string): string {
  if (!text.trim()) return text;
  const accented = text.replace(/[a-zA-Z]/g, (ch) => {
    const at = PLAIN.indexOf(ch);
    return at === -1 ? ch : ACCENTED[at];
  });
  const padding = '~'.repeat(Math.max(1, Math.ceil(text.length * 0.4) - 3));
  return `[${accented} ${padding}]`;
}

export const usePseudoLocale = create<{ on: boolean; set: (on: boolean) => void }>((set) => ({
  on: false,
  set: (on) => set({ on }),
}));

export function isRightToLeft(): boolean {
  return I18nManager.isRTL;
}

/** Flip the layout direction and reload so every screen lays out again. */
export function setRightToLeft(on: boolean) {
  I18nManager.allowRTL(on);
  I18nManager.forceRTL(on);
  DevSettings.reload();
}
