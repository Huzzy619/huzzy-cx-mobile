import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { create } from 'zustand';

import registry from './assistant-pages.json';
import { areaLabel, isEmptyArea, type Area } from './share/area';

/**
 * What Ask Kora can see on the phone (ASK-CTX-11, ASK-UX-10 to -13).
 *
 * The focused screen publishes its page key and what is on screen with `usePageContext`; long-press "Ask
 * Kora about this" pins a record. `composeContext` turns that into the chips the sheet shows and the
 * envelope the agent receives, from the same data, so what the chips show is exactly what is sent.
 *
 * The envelope carries ids, keys and filters only. Labels (names) stay on the device for the chips; the API
 * looks records up itself (ASK-CTX-02). The one exception is a transcript line the user long-pressed to ask
 * about (ASK-CTX-04): it shows in its own chip, so it is sent only while that chip is there.
 */

export type EntityRef = { type: string; id: string };
/** A record on screen; `label` is for the chip only and is never sent. */
export type PageEntity = EntityRef & { label?: string };

export type PagePart = {
  entity?: PageEntity;
  related?: EntityRef[];
  filters?: Record<string, string[]>;
  dateRange?: { from: string; to: string; compare?: 'previous' | 'none' };
  visible?: Record<string, string>;
  /** Short human summary for the page chip, e.g. "Last 7 days". */
  summary?: string;
};

/** Lines of a transcript the user chose to ask about (ASK-CTX-04). */
export type Selection = {
  kind: 'transcript';
  interactionId?: string;
  /** Seconds into the conversation, when the lines are timed. */
  from?: number;
  to?: number;
  text: string;
};

/** The server keeps this much of a selection; the chip shows less. */
export const SELECTION_LIMIT = 2000;
const CHIP_QUOTE = 40;

export type ChipKey = 'page' | 'entity' | 'selection' | 'area';
export type Chip = { key: ChipKey; label: string };

export type PageContextEnvelope = {
  version: 1;
  surface: 'mobile';
  /** 'voice' while the user is talking to Kora (AK16). */
  modality?: 'voice';
  route: string;
  page?: string;
  entity?: EntityRef;
  related?: EntityRef[];
  filters?: Record<string, string[]>;
  dateRange?: { from: string; to: string; compare?: 'previous' | 'none' };
  visible?: Record<string, string>;
  selection?: Selection;
  /** What the user drew a box round (AK19): ids and keys; the server looks the records up. */
  area?: Area;
};

export const NO_CONTEXT_LABEL = 'No page context';

type RegistryPage = { key: string; title: string; mobile_route: string | null };
const PAGES = new Map((registry.pages as RegistryPage[]).map((page) => [page.key, page]));

export function pageTitle(key: string | null): string | null {
  return key ? (PAGES.get(key)?.title ?? null) : null;
}

type PageContextState = {
  page: string | null;
  part: PagePart | null;
  /** A record chosen with long-press "Ask Kora about this"; wins over the screen's own. */
  pinned: PageEntity | null;
  selection: Selection | null;
  /** The part of the screen the user boxed, for the next message only. */
  area: Area | null;
  removed: ChipKey[];
  contextOff: boolean;
  publish: (page: string | null, part: PagePart | null) => void;
  pin: (entity: PageEntity | null) => void;
  select: (selection: Selection | null) => void;
  setArea: (area: Area | null) => void;
  removeChip: (key: ChipKey) => void;
  setContextOff: (off: boolean) => void;
};

export const usePageContextStore = create<PageContextState>((set) => ({
  page: null,
  part: null,
  pinned: null,
  selection: null,
  area: null,
  removed: [],
  contextOff: false,
  // A new screen starts with all its chips; a pin or a selection is for the screen it was made on.
  publish: (page, part) =>
    set((state) => (state.page === page ? { part } : { page, part, pinned: null, selection: null, area: null, removed: [] })),
  pin: (pinned) => set((state) => ({ pinned, removed: state.removed.filter((key) => key !== 'entity') })),
  select: (selection) =>
    set((state) => ({
      selection: selection && { ...selection, text: selection.text.slice(0, SELECTION_LIMIT) },
      removed: state.removed.filter((key) => key !== 'selection'),
    })),
  setArea: (area) =>
    set((state) => ({
      area: isEmptyArea(area) ? null : area,
      removed: state.removed.filter((key) => key !== 'area'),
    })),
  removeChip: (key) => set((state) => ({ removed: [...new Set([...state.removed, key])] })),
  setContextOff: (contextOff) => set({ contextOff }),
}));

/**
 * Publish this screen's page and what it shows while the screen has focus (ASK-CTX-11). Screens publish
 * only what is on screen: ids and filters, never record contents.
 */
export function usePageContext(page: string, part: PagePart | null = null) {
  const key = JSON.stringify(part);
  useFocusEffect(
    useCallback(() => {
      usePageContextStore.getState().publish(page, key === 'null' ? null : (JSON.parse(key) as PagePart));
    }, [page, key]),
  );
}

export type ComposedContext = {
  chips: Chip[];
  /** What the agent receives, or null to send no context at all. */
  envelope: PageContextEnvelope | null;
  /** Names the context for "Now looking at" lines. */
  label: string;
  /** Changes when the page or record changes, not when a label does. */
  key: string;
};

function humanize(value: string) {
  return value.replace(/_/g, ' ').replace(/^./, (first) => first.toUpperCase());
}

function quote(text: string) {
  const line = text.replace(/\s+/g, ' ').trim();
  return `“${line.length > CHIP_QUOTE ? `${line.slice(0, CHIP_QUOTE).trimEnd()}…` : line}”`;
}

type ComposeInput = {
  page: string | null;
  part: PagePart | null;
  pinned: PageEntity | null;
  selection: Selection | null;
  area?: Area | null;
  removed: readonly ChipKey[];
  contextOff: boolean;
};

export function composeContext(state: ComposeInput): ComposedContext {
  if (state.contextOff) return { chips: [], envelope: null, label: NO_CONTEXT_LABEL, key: 'off' };
  const page = state.page ? (PAGES.get(state.page) ?? null) : null;
  const part = state.part ?? {};
  const entity = state.pinned ?? part.entity ?? null;
  const keepPage = page !== null && !state.removed.includes('page');
  const keepEntity = entity !== null && !state.removed.includes('entity');
  const selection = state.selection;
  const keepSelection = selection !== null && !state.removed.includes('selection');
  const area = state.area && !isEmptyArea(state.area) && !state.removed.includes('area') ? state.area : null;

  const chips: Chip[] = [];
  if (keepPage) chips.push({ key: 'page', label: [page.title, part.summary].filter(Boolean).join(' · ') });
  if (keepEntity) chips.push({ key: 'entity', label: entity.label ?? humanize(entity.type) });
  if (keepSelection) chips.push({ key: 'selection', label: quote(selection.text) });
  if (area) chips.push({ key: 'area', label: areaLabel(area, false) });
  if (chips.length === 0) return { chips, envelope: null, label: NO_CONTEXT_LABEL, key: 'none' };

  const envelope: PageContextEnvelope = { version: 1, surface: 'mobile', route: '' };
  if (keepPage) {
    envelope.route = page.mobile_route ?? '';
    envelope.page = page.key;
    if (part.related?.length) envelope.related = part.related.slice(0, 5);
    if (part.filters && Object.keys(part.filters).length) envelope.filters = part.filters;
    if (part.dateRange) envelope.dateRange = part.dateRange;
    if (part.visible && Object.keys(part.visible).length) envelope.visible = part.visible;
  }
  if (keepEntity) envelope.entity = { type: entity.type, id: entity.id };
  if (keepSelection) envelope.selection = selection;
  if (area) envelope.area = area;

  const label = [keepPage ? page.title : '', keepEntity ? entity.label : undefined].filter(Boolean).join(' · ');
  return {
    chips,
    envelope,
    label: label || chips.map((chip) => chip.label).join(' · '),
    // The box is for one message, so it does not make the conversation look like it moved.
    key: `${keepPage ? page.key : ''}|${keepEntity ? `${entity.type}:${entity.id}` : ''}`,
  };
}

/** The context for the focused screen, recomputed when any part changes. */
export function useComposedContext(): ComposedContext {
  const page = usePageContextStore((state) => state.page);
  const part = usePageContextStore((state) => state.part);
  const pinned = usePageContextStore((state) => state.pinned);
  const selection = usePageContextStore((state) => state.selection);
  const area = usePageContextStore((state) => state.area);
  const removed = usePageContextStore((state) => state.removed);
  const contextOff = usePageContextStore((state) => state.contextOff);
  return useMemo(
    () => composeContext({ page, part, pinned, selection, area, removed, contextOff }),
    [page, part, pinned, selection, area, removed, contextOff],
  );
}
