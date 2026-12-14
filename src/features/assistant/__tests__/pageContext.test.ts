import { renderHook } from '@testing-library/react-native';

import { composeContext, NO_CONTEXT_LABEL, usePageContext, usePageContextStore } from '../pageContext';

// Focus effects run like plain effects in tests: the screen is focused.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});

const base = { page: 'replay', part: null, pinned: null, selection: null, removed: [], contextOff: false } as const;
const call = { type: 'interaction', id: 'itr-1', label: 'Conversation with Ada' };

beforeEach(() => {
  usePageContextStore.setState({
    page: null,
    part: null,
    pinned: null,
    selection: null,
    removed: [],
    contextOff: false,
  });
});

describe('composeContext', () => {
  it('sends ids and keys, never the labels the chips show (ASK-CTX-02)', () => {
    const context = composeContext({ ...base, part: { entity: call } });
    expect(context.chips).toEqual([
      { key: 'page', label: 'Conversation' },
      { key: 'entity', label: 'Conversation with Ada' },
    ]);
    expect(context.envelope).toEqual({
      version: 1,
      surface: 'mobile',
      route: '/(app)/conversations/[id]',
      page: 'replay',
      entity: { type: 'interaction', id: 'itr-1' },
    });
    expect(JSON.stringify(context.envelope)).not.toContain('Ada');
  });

  it('does not send a removed chip', () => {
    const context = composeContext({ ...base, part: { entity: call }, removed: ['page'] });
    expect(context.chips.map((chip) => chip.key)).toEqual(['entity']);
    expect(context.envelope).not.toHaveProperty('page');
    expect(context.envelope?.entity).toEqual({ type: 'interaction', id: 'itr-1' });
  });

  it('sends nothing with No page context, or when every chip is removed (ASK-UX-12, -13)', () => {
    expect(composeContext({ ...base, contextOff: true })).toMatchObject({ envelope: null, label: NO_CONTEXT_LABEL });
    expect(composeContext({ ...base, removed: ['page'] }).envelope).toBeNull();
  });

  it('prefers the record chosen with long-press over the screen’s own', () => {
    const pinned = { type: 'queue', id: 'q-1', label: 'Queue Billing' };
    const context = composeContext({ ...base, page: 'floor', part: { entity: call }, pinned });
    expect(context.envelope?.entity).toEqual({ type: 'queue', id: 'q-1' });
    expect(context.label).toBe('Supervisor floor · Queue Billing');
  });

  it('keys the context by page and record, not by wording', () => {
    const one = composeContext({ ...base, part: { entity: call } });
    const renamed = composeContext({ ...base, part: { entity: { ...call, label: 'Conversation with Ada O.' } } });
    expect(renamed.key).toBe(one.key);
    expect(composeContext({ ...base, page: 'floor' }).key).not.toBe(one.key);
  });
});

describe('selection (ASK-CTX-04)', () => {
  const lines = {
    kind: 'transcript',
    interactionId: 'itr-1',
    from: 42,
    to: 42,
    text: 'I was charged twice for December.',
  } as const;

  it('sends the long-pressed line with a chip that quotes it', () => {
    const context = composeContext({ ...base, pinned: call, selection: lines });
    expect(context.chips.map((chip) => chip.key)).toEqual(['page', 'entity', 'selection']);
    expect(context.chips[2].label).toBe('“I was charged twice for December.”');
    expect(context.envelope?.selection).toEqual(lines);
  });

  it('sends nothing of it once its chip is removed', () => {
    const context = composeContext({ ...base, selection: lines, removed: ['selection'] });
    expect(context.envelope?.selection).toBeUndefined();
  });

  it('caps the text and is dropped on a new screen', async () => {
    usePageContextStore.getState().select({ ...lines, text: 'x'.repeat(5000) });
    expect(usePageContextStore.getState().selection?.text).toHaveLength(2000);
    await renderHook(() => usePageContext('customer'));
    expect(usePageContextStore.getState().selection).toBeNull();
  });
});

describe('usePageContext', () => {
  it('publishes the focused screen and starts its chips fresh', async () => {
    usePageContextStore.setState({ page: 'floor', removed: ['page'], pinned: call });
    await renderHook(() => usePageContext('customer', { entity: { type: 'customer', id: 'c-1' } }));
    const state = usePageContextStore.getState();
    expect(state.page).toBe('customer');
    expect(state.part?.entity).toEqual({ type: 'customer', id: 'c-1' });
    expect(state.removed).toEqual([]);
    expect(state.pinned).toBeNull();
  });

  it('keeps a long-press pin while the same screen republishes', async () => {
    usePageContextStore.setState({ page: 'floor', pinned: call });
    await renderHook(() => usePageContext('floor'));
    expect(usePageContextStore.getState().pinned).toEqual(call);
  });
});
