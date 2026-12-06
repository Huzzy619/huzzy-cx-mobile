import { create } from 'zustand';

/** Live tab badge counts (MOB-IA-03). Null = unknown → no badge. Fed by realtime frames from M03. */
export type Counts = { offers: number | null; approvals: number | null; alerts: number | null };

export const useCounts = create<Counts & { setCount: (key: keyof Counts, value: number | null) => void }>((set) => ({
  offers: null,
  approvals: null,
  alerts: null,
  setCount: (key, value) => set({ [key]: value } as Partial<Counts>),
}));

/** Badge text: hidden when zero or unknown, capped at 99+. */
export function badgeText(count: number | null | undefined): string | undefined {
  if (count == null || count <= 0) return undefined;
  return count > 99 ? '99+' : String(count);
}
