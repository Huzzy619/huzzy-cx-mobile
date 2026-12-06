import { useCallback, useEffect, useRef, useState } from 'react';

import { encryptedStorage } from '@/lib/storage/encrypted';

/**
 * Composer and wrap-up drafts (M06): encrypted MMKV, so a draft survives the app being killed
 * and is wiped on sign-out with the rest of the private store. Keyed by interaction.
 */
export type DraftKind = 'reply' | 'wrapup';
export type WrapUpDraft = { code: string | null; notes: string; aiNotes: boolean };

const key = (kind: DraftKind, interactionId: string) => `draft.${kind}.${interactionId}`;

export async function loadDraft<T>(kind: DraftKind, interactionId: string): Promise<T | null> {
  const raw = (await encryptedStorage()).getString(key(kind, interactionId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function saveDraft<T>(kind: DraftKind, interactionId: string, value: T | null) {
  const store = await encryptedStorage();
  if (value === null) store.remove(key(kind, interactionId));
  else store.set(key(kind, interactionId), JSON.stringify(value));
}

export const clearDraft = (kind: DraftKind, interactionId: string) => saveDraft(kind, interactionId, null);

/**
 * A draft-backed value: restored once on mount, saved 400 ms after the last change.
 * `restored` tells the screen it may show "Draft restored".
 */
export function useDraft<T>(kind: DraftKind, interactionId: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  const [restored, setRestored] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let live = true;
    void loadDraft<T>(kind, interactionId).then((saved) => {
      if (!live) return;
      if (saved !== null) {
        setValue(saved);
        setRestored(true);
      }
      setReady(true);
    });
    return () => {
      live = false;
    };
  }, [kind, interactionId]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveDraft(kind, interactionId, next), 400);
    },
    [kind, interactionId],
  );

  const clear = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    setValue(initial);
    await clearDraft(kind, interactionId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, interactionId]);

  return { value, update, clear, ready, restored };
}
