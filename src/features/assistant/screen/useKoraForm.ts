import { useEffect, useRef } from 'react';

import { registerForm, unregisterForm } from './store';
import type { FormDecl, FormEntry, SubmitOutcome, Values } from './operate';

export type KoraForm = FormDecl & {
  /** What the fields hold now. */
  values: Values;
  /** The screen's own state setter for those fields. */
  setValues: (patch: Values) => void;
  /** What was saved when the screen loaded, to tell typing from Kora's fills. */
  saved: Values;
  /**
   * The screen's own save, given the values to save (not whatever its state
   * holds, which may not have rendered yet). Resolve with the outcome; never
   * throw for a validation error.
   */
  submit: (values: Values) => Promise<SubmitOutcome>;
};

/**
 * Declare a form Kora may fill and save (ASK-ACT-01, 02). Pass `null` until
 * the form has loaded and the user may use it (ASK-ACT-03).
 *
 * Kora fills fields through `setValues`, so the screen shows them as if typed,
 * and saves through `submit`, so the screen's validation and errors apply.
 */
export function useKoraForm(form: KoraForm | null) {
  const latest = useRef(form);
  // What the fields hold, including Kora's fills that haven't rendered yet.
  const live = useRef<Values>(form?.values ?? {});
  useEffect(() => {
    latest.current = form;
    live.current = { ...(form?.values ?? {}) };
  });
  const declared = form
    ? JSON.stringify({
        id: form.id,
        label: form.label,
        tier: form.tier,
        about: form.about,
        fields: form.fields,
        target: form.target,
      })
    : null;

  useEffect(() => {
    if (!declared) return;
    const decl = JSON.parse(declared) as FormDecl;
    const entry: FormEntry = {
      ...decl,
      values: () => ({ ...live.current }),
      initial: () => latest.current?.saved ?? {},
      setValues: (patch) => {
        live.current = { ...live.current, ...patch };
        latest.current?.setValues(patch);
      },
      submit: async (values) =>
        (await latest.current?.submit(values)) ?? {
          ok: false,
          error: 'That form is no longer on the screen.',
        },
    };
    registerForm(entry);
    return () => unregisterForm(decl.id);
  }, [declared]);
}
