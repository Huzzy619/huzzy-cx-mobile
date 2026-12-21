import { act , renderHook } from '@testing-library/react-native';

import { clearMarks, measureMarks, useKoraMark, type MeasuredMark } from '@/ui/koraMarks';

import { areaLabel, isEmptyArea, MAX_PANELS, MAX_RECORDS, parseRecord, selectInBox } from '../share/area';
import {
  base64Bytes,
  boxFromDrag,
  fitsLimit,
  IMAGE_MARKER,
  isUsableBox,
  MAX_BYTES,
  messageContent,
  resizeTo,
  withoutPictures,
} from '../share/frameMath';
import { useShareStore } from '../share/shareStore';
import { composeContext, usePageContextStore } from '../pageContext';

const at = (y: number, extra: Partial<MeasuredMark>): MeasuredMark => ({
  box: { x: 0, y, width: 100, height: 40 },
  ...extra,
});

describe('frame maths', () => {
  it('shrinks a big picture on its long side and leaves a small one alone', () => {
    expect(resizeTo({ width: 2048, height: 1024 })).toEqual({ width: 1024 });
    expect(resizeTo({ width: 600, height: 4000 })).toEqual({ height: 1024 });
    expect(resizeTo({ width: 800, height: 600 })).toBeNull();
  });

  it('makes the same box whichever way the finger went, inside the screen', () => {
    const screen = { width: 400, height: 800 };
    const forward = boxFromDrag({ x: 50, y: 100 }, { x: 250, y: 300 }, screen);
    expect(forward).toEqual({ x: 50, y: 100, width: 200, height: 200 });
    expect(boxFromDrag({ x: 250, y: 300 }, { x: 50, y: 100 }, screen)).toEqual(forward);
    expect(boxFromDrag({ x: 300, y: 700 }, { x: 900, y: 1200 }, screen)).toEqual({
      x: 300,
      y: 700,
      width: 100,
      height: 100,
    });
  });

  it('treats a tiny drag as a tap', () => {
    expect(isUsableBox({ x: 0, y: 0, width: 5, height: 200 })).toBe(false);
    expect(isUsableBox({ x: 0, y: 0, width: 40, height: 40 })).toBe(true);
  });

  it('weighs a picture from its base64', () => {
    expect(base64Bytes('QUJD')).toBe(3);
    expect(base64Bytes('QQ==')).toBe(1);
    expect(fitsLimit('A'.repeat(Math.floor((MAX_BYTES * 4) / 3) + 100))).toBe(false);
    expect(fitsLimit('A'.repeat(1000))).toBe(true);
  });

  it('sends plain text with no picture and parts with one', () => {
    expect(messageContent('hi', [])).toBe('hi');
    expect(messageContent('what is this?', [{ mimeType: 'image/jpeg', value: 'AAAA' }])).toEqual([
      { type: 'text', text: 'what is this?' },
      { type: 'image', source: { type: 'data', value: 'AAAA', mimeType: 'image/jpeg' } },
    ]);
  });

  it('sends earlier messages back without their pictures', () => {
    const history = [
      { role: 'user', content: messageContent('look', [{ mimeType: 'image/jpeg', value: 'AAAA' }]) },
      { role: 'assistant', content: 'A red banner.' },
    ];
    const cleaned = withoutPictures(history);
    expect(cleaned[0].content).toBe(`look\n${IMAGE_MARKER}`);
    expect(cleaned[1]).toBe(history[1]);
    expect(JSON.stringify(cleaned)).not.toContain('AAAA');
  });
});

describe('area selection', () => {
  it('reads a record marker and refuses a bad one', () => {
    expect(parseRecord('interaction:3f2a-1')).toEqual({ type: 'interaction', id: '3f2a-1' });
    for (const bad of [null, '', 'interaction', ':id', 'type:', 'Bad Type:1', `x:${'y'.repeat(65)}`]) {
      expect(parseRecord(bad)).toBeNull();
    }
  });

  it('takes what the box touches, top to bottom, each once', () => {
    const marked = [
      at(300, { record: 'customer:c2' }),
      at(0, { record: 'interaction:i1' }),
      at(60, { record: 'interaction:i1' }),
      at(100, { panel: 'escalations', bucket: '2026-12-18' }),
      at(900, { record: 'queue:far-away' }),
      at(140, { record: 'nonsense' }),
    ];
    expect(selectInBox(marked, { x: 10, y: 0, width: 50, height: 400 })).toEqual({
      records: [
        { type: 'interaction', id: 'i1' },
        { type: 'customer', id: 'c2' },
      ],
      panels: [{ key: 'escalations', bucket: '2026-12-18' }],
    });
  });

  it('is empty when the box misses everything, and never carries more than the server keeps', () => {
    expect(isEmptyArea(selectInBox([at(500, { record: 'queue:q1' })], { x: 0, y: 0, width: 50, height: 50 }))).toBe(
      true,
    );
    const many = Array.from({ length: 30 }, (_, i) => at(i * 50, { record: `customer:c${i}`, panel: `p${i}` }));
    const area = selectInBox(many, { x: 0, y: 0, width: 100, height: 5000 });
    expect(area.records).toHaveLength(MAX_RECORDS);
    expect(area.panels).toHaveLength(MAX_PANELS);
  });

  it('says what the box holds', () => {
    const area = {
      records: [
        { type: 'customer', id: '1' },
        { type: 'customer', id: '2' },
      ],
      panels: [{ key: 'x' }],
    };
    expect(areaLabel(area, false)).toBe('Selected area · 2 records, 1 chart');
    expect(areaLabel({ records: [], panels: [] }, false)).toBe('Selected area · nothing marked');
  });
});

describe('marks on screen', () => {
  afterEach(clearMarks);

  it('measures what is registered, and forgets it when it goes', async () => {
    const view = {
      measureInWindow: (done: (x: number, y: number, w: number, h: number) => void) => done(5, 10, 100, 40),
    };
    const ref = { current: view };
    const { unmount } = await renderHook(() => useKoraMark(ref, { record: 'customer:c1' }));
    expect(await measureMarks()).toEqual([{ record: 'customer:c1', box: { x: 5, y: 10, width: 100, height: 40 } }]);
    await unmount();
    expect(await measureMarks()).toEqual([]);
  });

  it('leaves out a row that has no size yet', async () => {
    const view = { measureInWindow: (done: (x: number, y: number, w: number, h: number) => void) => done(0, 0, 0, 0) };
    const ref = { current: view };
    await renderHook(() => useKoraMark(ref, { record: 'customer:c1' }));
    expect(await measureMarks()).toEqual([]);
  });
});

describe('the box in the page context', () => {
  const base = { page: 'replay', part: null, pinned: null, selection: null, removed: [], contextOff: false } as const;
  const area = { records: [{ type: 'customer', id: 'c1' }], panels: [] };

  it('adds a chip and the envelope part, and one tap on the chip removes both', () => {
    const shown = composeContext({ ...base, area });
    expect(shown.chips.map((chip) => chip.key)).toContain('area');
    expect(shown.envelope?.area).toEqual(area);
    const removed = composeContext({ ...base, area, removed: ['area'] });
    expect(removed.chips.map((chip) => chip.key)).not.toContain('area');
    expect(removed.envelope?.area).toBeUndefined();
  });

  it('is cleared when the user moves to another screen', () => {
    usePageContextStore.setState({ page: 'replay', area: null, removed: [] });
    act(() => usePageContextStore.getState().setArea(area));
    act(() => usePageContextStore.getState().publish('customers', null));
    expect(usePageContextStore.getState().area).toBeNull();
  });
});

describe('a photo waiting to go', () => {
  it('goes once and is then forgotten', () => {
    const photo = { mimeType: 'image/jpeg', value: 'AAAA' };
    act(() => useShareStore.getState().setPhoto(photo));
    expect(useShareStore.getState().hasFrame()).toBe(true);
    expect(useShareStore.getState().takeForMessage()).toEqual([photo]);
    expect(useShareStore.getState().hasFrame()).toBe(false);
    expect(useShareStore.getState().takeForMessage()).toEqual([]);
  });
});
