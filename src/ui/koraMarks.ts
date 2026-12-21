import { useEffect, useId } from 'react';

/** Anything a ref to a `View` points at: all the selection needs is where it is on screen. */
export type Measurable = {
  measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void;
};
type MarkRef = { current: Measurable | null };

/**
 * Which things on a screen are records or chart panels, so Ask Kora's "select an area" can name what a
 * dragged box covers (AK19, ASK-VOICE-66). A row or card registers itself while it is mounted; the
 * selection measures the registered ones when the box is released.
 *
 * Lives in `ui` so any feature can mark its rows without importing the assistant feature.
 */
export type Mark = {
  /** "type:id", e.g. "customer:3f2a…". */
  record?: string;
  /** A chart or panel key, e.g. "escalations". */
  panel?: string;
  series?: string;
  bucket?: string;
};

export type MeasuredMark = Mark & { box: { x: number; y: number; width: number; height: number } };

const marks = new Map<string, { ref: MarkRef; mark: Mark }>();

/** Register `ref` as a record or panel while the component is mounted. */
export function useKoraMark(ref: MarkRef, mark: Mark | null) {
  const id = useId();
  const { record, panel, series, bucket } = mark ?? {};
  const has = mark !== null;
  useEffect(() => {
    if (!has) return;
    marks.set(id, { ref, mark: { record, panel, series, bucket } });
    return () => {
      marks.delete(id);
    };
  }, [id, ref, has, record, panel, series, bucket]);
}

/** Where every marked thing is in the window now. Things that can't be measured are left out. */
export async function measureMarks(): Promise<MeasuredMark[]> {
  const measured = await Promise.all(
    [...marks.values()].map(
      ({ ref, mark }) =>
        new Promise<MeasuredMark | null>((resolve) => {
          const view = ref.current;
          if (!view) return resolve(null);
          view.measureInWindow((x, y, width, height) =>
            resolve(width > 0 && height > 0 ? { ...mark, box: { x, y, width, height } } : null),
          );
        }),
    ),
  );
  return measured.filter((item): item is MeasuredMark => item !== null);
}

/** For tests. */
export function clearMarks() {
  marks.clear();
}
