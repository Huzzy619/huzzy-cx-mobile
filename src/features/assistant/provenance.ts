/**
 * "How I got this" (ASK-UX-30): what Ask Kora looked up for each answer.
 *
 * The agent sends a `kora.provenance` event per lookup while it answers, and the history endpoint returns
 * the same entries for earlier answers. Entries are kept per question (the user message id), because one
 * answer can rest on several lookups. A figure in a card or chart carries the id of its lookup; tapping
 * "How I got this" on it opens the list with that entry marked. The same model as the web.
 */
import { create } from 'zustand';

import type { components } from '@/api/schema';

export const PROVENANCE_EVENT = 'kora.provenance';

export type ProvenanceEntry = components['schemas']['ProvenanceOut'];

type ProvenanceState = {
  byQuestion: Record<string, ProvenanceEntry[]>;
  focus: string | null;
  add: (questionId: string, entry: ProvenanceEntry) => void;
  load: (byQuestion: Record<string, ProvenanceEntry[]>) => void;
  setFocus: (source: string | null) => void;
};

export const useProvenanceStore = create<ProvenanceState>((set) => ({
  byQuestion: {},
  focus: null,
  add: (questionId, entry) =>
    set((state) => {
      const entries = (state.byQuestion[questionId] ?? []).filter((item) => item.id !== entry.id);
      return { byQuestion: { ...state.byQuestion, [questionId]: [...entries, entry] } };
    }),
  load: (byQuestion) => set({ byQuestion, focus: null }),
  setFocus: (focus) => set({ focus }),
}));

/** Reads a `kora.provenance` event value, or null when it isn't one. */
export function readProvenance(value: unknown): ProvenanceEntry | null {
  if (!value || typeof value !== 'object') return null;
  const entry = value as Partial<ProvenanceEntry>;
  if (typeof entry.id !== 'string' || typeof entry.label !== 'string') return null;
  return {
    id: entry.id,
    tool: entry.tool ?? '',
    label: entry.label,
    start: entry.start ?? null,
    end: entry.end ?? null,
    filters: entry.filters ?? {},
    count: entry.count ?? null,
    read_at: entry.read_at ?? new Date().toISOString(),
    excludes_simulations: Boolean(entry.excludes_simulations),
    own_only: Boolean(entry.own_only),
  };
}
