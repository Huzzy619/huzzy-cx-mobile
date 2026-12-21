import { useEffect, useRef } from 'react';

import { registerAction, unregisterAction } from './store';
import type { ActionDecl, ActionEntry } from './operate';

export type KoraAction = ActionDecl & Pick<ActionEntry, 'run' | 'undo'>;

/**
 * Declare a button, tab, toggle or menu item Kora may use (ASK-ACT-01, 02).
 *
 * Pass `null` while the user can't see or use the control: a control that is
 * hidden or disabled is not published (ASK-ACT-03). `run` is the screen's own
 * handler, so its validation, permission checks and messages are the ones a
 * person gets. `tier` says what pressing it does; see `operate.ts`.
 */
export function useKoraAction(action: KoraAction | null) {
  const latest = useRef(action);
  useEffect(() => {
    latest.current = action;
  });
  const declared = action
    ? JSON.stringify({
        id: action.id,
        label: action.label,
        tier: action.tier,
        about: action.about,
        target: action.target,
        undo: Boolean(action.undo),
      })
    : null;

  useEffect(() => {
    if (!declared) return;
    const decl = JSON.parse(declared) as ActionDecl & { undo: boolean };
    const entry: ActionEntry = {
      id: decl.id,
      label: decl.label,
      tier: decl.tier,
      about: decl.about,
      target: decl.target,
      run: () => latest.current?.run(),
      undo: decl.undo ? () => latest.current?.undo?.() : undefined,
    };
    registerAction(entry);
    return () => unregisterAction(decl.id);
  }, [declared]);
}
