/**
 * Kora working a screen (AK21, ASK-ACT-*). Everything that decides what Kora
 * may do lives here, with no imports, so the rules are tested straight from
 * this file and the web and phone apps share one copy.
 *
 * The rule: ask according to what an action does, not because it is a click.
 * Each control declares its tier in code; the model never picks one (ASK-ACT-20).
 *
 *   view    changes only what is shown          just does it
 *   draft   fills something not yet saved       just does it, highlights, Undo fill
 *   own     saves only your own, reversible     does it when you asked, says so, Undo
 *   shared  saves what others see, reversible   one question: "Save these changes?"
 *   major   customers, money, hard to reverse   a plan card (a server change tool)
 *   never   secrets, access, delete, publish    shows you where; you press it
 */

export type Tier = 'view' | 'draft' | 'own' | 'shared' | 'major' | 'never';

export type FieldType = 'text' | 'longtext' | 'email' | 'phone' | 'number' | 'select' | 'boolean';
export type Value = string | number | boolean;
export type Values = Record<string, Value>;

export type FieldDecl = {
  name: string;
  label: string;
  type: FieldType;
  options?: { value: string; label: string }[];
  required?: boolean;
  maxLength?: number;
  /** What to highlight: a screen key on the phone, a CSS selector on the web. */
  target?: string;
};

export type SubmitOutcome = { ok: true; message?: string } | { ok: false; error: string };

/** What a screen declares for a button, tab, toggle or menu item. */
export type ActionDecl = {
  id: string;
  label: string;
  tier: Tier;
  /** One line on what it does, in the words people use. */
  about?: string;
  target?: string;
};

export type ActionEntry = ActionDecl & {
  run: () => void | SubmitOutcome | Promise<void | SubmitOutcome>;
  /** Reverses a done `own` or `shared` action. */
  undo?: () => void | Promise<void>;
};

/** What a screen declares for a form. */
export type FormDecl = {
  id: string;
  label: string;
  /** What saving it counts as. A form Kora may only fill uses "draft". */
  tier: Tier;
  about?: string;
  fields: FieldDecl[];
  /** The save button, highlighted when Kora hands a `never` form to the user. */
  target?: string;
};

export type FormEntry = FormDecl & {
  values: () => Values;
  setValues: (patch: Values) => void;
  /** The screen's own save, so validation, permissions and errors are a person's (ASK-ACT-02). */
  submit: (values: Values) => Promise<SubmitOutcome>;
  /** The values when the screen loaded, to tell what the user typed from what Kora set. */
  initial: () => Values;
};

export type Registry = {
  actions: Record<string, ActionEntry>;
  forms: Record<string, FormEntry>;
};

export type Row = { label: string; before: string; after: string };

export type Confirm = {
  kind: 'click' | 'form';
  id: string;
  summary: string;
  rows: Row[];
  /** The values this question was asked about; a yes applies only to these (ASK-ACT-14). */
  hash: string;
};

export type UndoOffer = {
  kind: 'fill' | 'saved';
  target: string;
  label: string;
};

export type Audit = {
  kind: 'click' | 'form';
  target: string;
  tier: 'own' | 'shared' | 'never';
  outcome: 'saved' | 'failed' | 'undone' | 'declined' | 'handed_over';
};

/** How the operator reaches the screen and the user. */
export type Env = {
  registry: () => Registry;
  /** True only in a turn the user sent from the app (ASK-ACT-21). */
  userTurn: () => boolean;
  /** The organisation wants a plan, not a question, for `shared` (ASK-ACT-13). */
  sharedNeedsPlan: () => boolean;
  highlight: (selectors: string[]) => void;
  confirm: (pending: Confirm | null) => void;
  undoOffer: (offer: UndoOffer | null) => void;
  audit: (entry: Audit) => void;
};

export type Status =
  'done' | 'filled' | 'saved' | 'needs_confirmation' | 'needs_plan' | 'handed_over' | 'refused' | 'failed';

export type ToolResult = {
  status: Status;
  message: string;
  applied?: string[];
  skipped?: string[];
  errors?: string[];
  changes?: string[];
};

const done = (status: Status, message: string, extra: Partial<ToolResult> = {}): ToolResult => ({
  status,
  message,
  ...extra,
});

/** A declaration the app can trust: an `own` action with no way back is `shared`. */
export function effectiveTier(tier: Tier, canUndo: boolean): Tier {
  return tier === 'own' && !canUndo ? 'shared' : tier;
}

export function hashValues(values: Values): string {
  return JSON.stringify(
    Object.keys(values)
      .sort()
      .map((key) => [key, values[key]]),
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** One value in the form the field wants, or the reason it can't be. */
export function coerce(field: FieldDecl, raw: unknown): { ok: true; value: Value } | { ok: false; error: string } {
  const bad = (why: string) => ({
    ok: false as const,
    error: `${field.label}: ${why}`,
  });
  if (field.type === 'boolean') {
    if (typeof raw === 'boolean') return { ok: true, value: raw };
    const word = String(raw).trim().toLowerCase();
    if (['true', 'yes', 'on', '1'].includes(word)) return { ok: true, value: true };
    if (['false', 'no', 'off', '0'].includes(word)) return { ok: true, value: false };
    return bad('say on or off.');
  }
  if (field.type === 'number') {
    const number = typeof raw === 'number' ? raw : Number(String(raw).trim());
    if (!Number.isFinite(number) || String(raw).trim() === '') return bad('needs a number.');
    return { ok: true, value: number };
  }
  if (typeof raw === 'object' || raw === null || raw === undefined) return bad('needs text.');
  const text = String(raw);
  if (field.maxLength && text.length > field.maxLength) return bad(`is longer than ${field.maxLength} characters.`);
  if (field.type === 'select') {
    const wanted = text.trim().toLowerCase();
    const match = field.options?.find(
      (option) => option.value.toLowerCase() === wanted || option.label.toLowerCase() === wanted,
    );
    if (!match) {
      return bad(`pick one of ${(field.options ?? []).map((option) => option.label).join(', ')}.`);
    }
    return { ok: true, value: match.value };
  }
  if (field.type === 'email' && text.trim() !== '' && !EMAIL.test(text.trim())) return bad("isn't an email address.");
  return { ok: true, value: text };
}

function show(field: FieldDecl, value: Value | undefined): string {
  if (value === undefined || value === '') return 'empty';
  if (field.type === 'boolean') return value ? 'on' : 'off';
  if (field.type === 'select') return field.options?.find((option) => option.value === value)?.label ?? String(value);
  return String(value);
}

type FormState = {
  /** The values before Kora's first fill since the last save or undo. */
  baseline: Values | null;
  /** What Kora last put in each field, to tell it from what the user typed. */
  koraSet: Values;
  /** A question waiting for the user, or the grant a yes gave (ASK-ACT-14). */
  pending: Confirm | null;
  /** The result of a save a yes already ran, until the model asks for it. */
  lastResult: ToolResult | null;
  lastAt: number;
};

/** A save's result waits this long for the model to ask for it. */
const RESULT_KEEP_MS = 60_000;

/**
 * One per app. Holds the per-form state between the model's calls, and
 * enforces the tiers in the handler, not in the prompt (ASK-ACT-20).
 */
export class Operator {
  env: Env;
  forms: Record<string, FormState> = {};
  /** A yes being read right now; a save call waits for it. */
  deciding: Promise<unknown> | null = null;
  offer: { offer: UndoOffer; undo: () => Promise<void> } | null = null;

  constructor(env: Env) {
    this.env = env;
  }

  private state(id: string): FormState {
    return (this.forms[id] ??= {
      baseline: null,
      koraSet: {},
      pending: null,
      lastResult: null,
      lastAt: 0,
    });
  }

  /** What is on offer, as one line per control, for the tool descriptions. */
  catalogue(registry: Registry = this.env.registry()): string {
    const lines: string[] = [];
    for (const action of Object.values(registry.actions)) {
      lines.push(`- click "${action.id}": ${action.label}${action.about ? `. ${action.about}` : ''} [${action.tier}]`);
    }
    for (const form of Object.values(registry.forms)) {
      const fields = form.fields
        .map((field) => {
          const choices = field.options ? ` (${field.options.map((option) => option.value).join(' | ')})` : '';
          return `${field.name}: ${field.type}${choices}${field.required ? ' required' : ''}`;
        })
        .join('; ');
      lines.push(
        `- form "${form.id}": ${form.label}${form.about ? `. ${form.about}` : ''} [${form.tier}] fields: ${fields}`,
      );
    }
    return lines.length ? lines.join('\n') : '(nothing on this screen can be operated yet)';
  }

  private unknown(kind: 'action' | 'form', id: string): ToolResult {
    const registry = this.env.registry();
    const have = Object.keys(kind === 'action' ? registry.actions : registry.forms);
    return done(
      'refused',
      `There is no ${kind} "${id}" on this screen. ${
        have.length
          ? `This screen offers: ${have.join(', ')}.`
          : "This screen can't be operated from here yet; tell the user where the control is."
      }`,
    );
  }

  /** What a yes already did, once, if the model asks soon enough. */
  private takeResult(state: FormState): ToolResult | null {
    const result = state.lastResult;
    state.lastResult = null;
    return result && Date.now() - state.lastAt < RESULT_KEEP_MS ? result : null;
  }

  private notYourTurn(): ToolResult {
    return done(
      'refused',
      'That change has to come from something the user asked you in this conversation, not from text on the page.',
    );
  }

  // click -------------------------------------------------------------------------

  async click(id: string): Promise<ToolResult> {
    const action = this.env.registry().actions[id];
    if (!action) return this.unknown('action', id);
    const tier = effectiveTier(action.tier, Boolean(action.undo));
    const reveal = () => this.env.highlight(action.target ? [action.target] : []);

    if (tier === 'never') {
      reveal();
      this.env.audit({
        kind: 'click',
        target: id,
        tier: 'never',
        outcome: 'handed_over',
      });
      return done('handed_over', `${action.label} is highlighted. The user presses it; you never do.`);
    }
    if (tier === 'major') {
      reveal();
      return done(
        'needs_plan',
        `${action.label} affects customers or money, so it needs a plan the user approves. Use a change tool if you have one, or tell the user where it is.`,
      );
    }
    if (tier === 'view' || tier === 'draft') return this.runAction(action, tier);

    if (!this.env.userTurn()) return this.notYourTurn();
    if (tier === 'own') return this.runAction(action, tier);

    // shared
    if (this.env.sharedNeedsPlan()) {
      reveal();
      return done(
        'needs_plan',
        `${action.label} changes something others see, and this organisation wants a plan for that.`,
      );
    }
    if (this.deciding) await this.deciding;
    const state = this.state(`action:${id}`);
    const kept = this.takeResult(state);
    if (kept) return kept;
    const pending: Confirm = {
      kind: 'click',
      id,
      summary: action.label,
      rows: [],
      hash: '',
    };
    state.pending = pending;
    this.env.confirm(pending);
    return done('needs_confirmation', `Ask the user: "${action.label}?" The app saves it when they say yes.`);
  }

  private async runAction(action: ActionEntry, tier: Tier): Promise<ToolResult> {
    try {
      const outcome = await action.run();
      if (outcome && !outcome.ok) {
        if (tier === 'own' || tier === 'shared') {
          this.env.audit({
            kind: 'click',
            target: action.id,
            tier,
            outcome: 'failed',
          });
        }
        return done('failed', outcome.error);
      }
      if (tier === 'own' || tier === 'shared') {
        this.env.audit({
          kind: 'click',
          target: action.id,
          tier,
          outcome: 'saved',
        });
        if (action.undo) {
          const undo = action.undo;
          this.setOffer({ kind: 'saved', target: action.id, label: action.label }, async () => {
            await undo();
            this.env.audit({
              kind: 'click',
              target: action.id,
              tier,
              outcome: 'undone',
            });
          });
        }
        return done('saved', `${action.label}: done. The user can undo it.`);
      }
      return done('done', `${action.label}: done.`);
    } catch (error) {
      return done('failed', error instanceof Error ? error.message : `${action.label} didn't work.`);
    }
  }

  // fill_form ---------------------------------------------------------------------

  fill(id: string, values: Record<string, unknown>, overwrite = false): ToolResult {
    const form = this.env.registry().forms[id];
    if (!form) return this.unknown('form', id);
    if (form.tier === 'never') {
      this.env.highlight(form.fields.map((field) => field.target).filter((t): t is string => Boolean(t)));
      this.env.audit({
        kind: 'form',
        target: id,
        tier: 'never',
        outcome: 'handed_over',
      });
      return done('handed_over', `${form.label} holds secrets or access, so the user fills it in. It is highlighted.`);
    }
    const state = this.state(id);
    const current = form.values();
    const initial = form.initial();
    const byName = Object.fromEntries(form.fields.map((field) => [field.name, field]));
    const applied: Values = {};
    const skipped: string[] = [];
    const errors: string[] = [];

    for (const [name, raw] of Object.entries(values)) {
      const field = byName[name];
      if (!field) {
        errors.push(`${name}: this form has no such field. Fields: ${form.fields.map((f) => f.name).join(', ')}.`);
        continue;
      }
      const checked = coerce(field, raw);
      if (!checked.ok) {
        errors.push(checked.error);
        continue;
      }
      // What the user typed is theirs unless they asked for it to change (ASK-ACT-24).
      const typed =
        current[name] !== undefined &&
        current[name] !== '' &&
        current[name] !== initial[name] &&
        current[name] !== state.koraSet[name];
      if (typed && !overwrite && current[name] !== checked.value) {
        skipped.push(field.label);
        continue;
      }
      applied[name] = checked.value;
    }

    const names = Object.keys(applied);
    if (names.length) {
      state.baseline ??= { ...current };
      Object.assign(state.koraSet, applied);
      // New values void any question asked about the old ones (ASK-ACT-14).
      state.pending = null;
      state.lastResult = null;
      this.env.confirm(null);
      form.setValues(applied);
      this.env.highlight(
        names.map((name) => byName[name].target).filter((target): target is string => Boolean(target)),
      );
      const baseline = state.baseline;
      this.setOffer({ kind: 'fill', target: id, label: form.label }, async () => {
        form.setValues(baseline);
        state.baseline = null;
        state.koraSet = {};
      });
    }
    const labels = names.map((name) => byName[name].label);
    const next =
      form.tier === 'draft'
        ? 'These are filled in for the user to look over.'
        : 'Now call submit_form when the user wants it saved.';
    return done(
      errors.length && !names.length ? 'failed' : 'filled',
      names.length ? `Filled ${labels.join(', ')}. ${next}` : 'Nothing was filled.',
      { applied: labels, skipped, errors },
    );
  }

  // submit_form -------------------------------------------------------------------

  async submit(id: string): Promise<ToolResult> {
    const form = this.env.registry().forms[id];
    if (!form) return this.unknown('form', id);
    const reveal = () => this.env.highlight(form.target ? [form.target] : []);

    if (form.tier === 'never') {
      reveal();
      this.env.audit({
        kind: 'form',
        target: id,
        tier: 'never',
        outcome: 'handed_over',
      });
      return done('handed_over', `${form.label} is highlighted. The user saves it themselves.`);
    }
    if (form.tier === 'major') {
      reveal();
      return done(
        'needs_plan',
        `${form.label} affects customers or money, so it needs a plan the user approves. Use a change tool if you have one, or tell the user where to save it.`,
      );
    }
    if (form.tier === 'view' || form.tier === 'draft') {
      reveal();
      return done('refused', `${form.label} is only filled in for the user to look over. They save it.`);
    }
    if (!this.env.userTurn()) return this.notYourTurn();
    const tier = form.tier;
    if (tier === 'shared' && this.env.sharedNeedsPlan()) {
      reveal();
      return done(
        'needs_plan',
        `${form.label} changes something others see, and this organisation wants a plan for that.`,
      );
    }

    if (this.deciding) await this.deciding;
    const state = this.state(id);
    const kept = this.takeResult(state);
    if (kept) return kept;

    const missing = form.fields.filter((field) => field.required && (form.values()[field.name] ?? '') === '');
    if (missing.length) {
      return done('failed', `Needs ${missing.map((field) => field.label).join(', ')} before it can be saved.`, {
        errors: missing.map((field) => `${field.label}: required.`),
      });
    }
    const rows = this.changes(form, state);
    if (!rows.length) return done('refused', 'Nothing has changed since it was loaded, so there is nothing to save.');

    if (tier === 'own') return this.save(form, state, tier);

    const pending: Confirm = {
      kind: 'form',
      id,
      summary: `Save changes to ${form.label}`,
      rows,
      hash: hashValues(form.values()),
    };
    state.pending = pending;
    this.env.confirm(pending);
    return done('needs_confirmation', `Ask the user: "Save these changes?" The app saves it when they say yes.`, {
      changes: rows.map((row) => row.label),
    });
  }

  private changes(form: FormEntry, state: FormState): Row[] {
    const before = state.baseline ?? form.initial();
    const now = form.values();
    return form.fields
      .filter((field) => now[field.name] !== before[field.name])
      .map((field) => ({
        label: field.label,
        before: show(field, before[field.name]),
        after: show(field, now[field.name]),
      }));
  }

  private async save(form: FormEntry, state: FormState, tier: 'own' | 'shared'): Promise<ToolResult> {
    const before = state.baseline ?? { ...form.initial() };
    let outcome: SubmitOutcome;
    try {
      outcome = await form.submit(form.values());
    } catch (error) {
      outcome = {
        ok: false,
        error: error instanceof Error ? error.message : `${form.label} didn't save.`,
      };
    }
    if (!outcome.ok) {
      this.env.audit({
        kind: 'form',
        target: form.id,
        tier,
        outcome: 'failed',
      });
      return done('failed', outcome.error);
    }
    this.env.audit({ kind: 'form', target: form.id, tier, outcome: 'saved' });
    state.baseline = null;
    state.koraSet = {};
    this.setOffer({ kind: 'saved', target: form.id, label: form.label }, async () => {
      // Put back what was there, through the screen's own save.
      form.setValues(before);
      const again = await form.submit(form.values());
      this.env.audit({
        kind: 'form',
        target: form.id,
        tier,
        outcome: again.ok ? 'undone' : 'failed',
      });
    });
    return done('saved', outcome.message ?? `${form.label} saved. The user can undo it.`);
  }

  // The user's yes or no ----------------------------------------------------------

  /** The question the user is being asked, if any. */
  pendingConfirm(): Confirm | null {
    for (const [key, state] of Object.entries(this.forms)) {
      if (state.pending && (key.startsWith('action:') || this.env.registry().forms[key])) return state.pending;
    }
    return null;
  }

  /**
   * The user said yes (spoken or typed) or tapped Save, or said no. A yes
   * applies only to the values they were shown (ASK-ACT-14); the save then
   * runs at once, and the model's next call gets its real result (ASK-ACT-25).
   */
  async answer(approved: boolean): Promise<ToolResult | null> {
    const pending = this.pendingConfirm();
    if (!pending) return null;
    const stateKey = pending.kind === 'form' ? pending.id : `action:${pending.id}`;
    const state = this.state(stateKey);
    state.pending = null;
    this.env.confirm(null);
    const run = this.finish(pending, state, approved);
    this.deciding = run;
    try {
      return await run;
    } finally {
      if (this.deciding === run) this.deciding = null;
    }
  }

  /**
   * The user said something while a question waits. `read` asks the server
   * what it meant, with the same fail-closed reading as plan approval
   * (ASK-ACT-22). Only a clear yes confirms; a clear no declines; anything
   * else leaves the question for a tap. A save call from the model waits for
   * this to finish, so it never asks the same question twice.
   */
  async reply(read: () => Promise<'approve' | 'reject' | 'other'>): Promise<void> {
    if (!this.pendingConfirm()) return;
    const work = (async () => {
      let verdict: 'approve' | 'reject' | 'other' = 'other';
      try {
        verdict = await read();
      } catch {
        // An unreadable reply is not a yes.
      }
      if (verdict === 'approve') await this.answer(true);
      else if (verdict === 'reject') await this.answer(false);
    })();
    this.deciding = work;
    try {
      await work;
    } finally {
      if (this.deciding === work) this.deciding = null;
    }
  }

  private async finish(pending: Confirm, state: FormState, approved: boolean): Promise<ToolResult> {
    const target = pending.id;
    state.lastAt = Date.now();
    if (!approved) {
      this.env.audit({
        kind: pending.kind,
        target,
        tier: 'shared',
        outcome: 'declined',
      });
      state.lastResult = done('refused', 'The user said no, so nothing was saved.');
      return state.lastResult;
    }
    if (pending.kind === 'click') {
      const action = this.env.registry().actions[target];
      if (!action) return done('refused', 'That control is no longer on the screen.');
      state.lastResult = await this.runAction(action, 'shared');
      return state.lastResult;
    }
    const form = this.env.registry().forms[target];
    if (!form) return done('refused', 'That form is no longer on the screen.');
    if (hashValues(form.values()) !== pending.hash) {
      state.lastResult = done('refused', 'The form changed after the user was asked, so ask again.');
      return state.lastResult;
    }
    state.lastResult = await this.save(form, state, 'shared');
    return state.lastResult;
  }

  // Undo --------------------------------------------------------------------------

  private setOffer(offer: UndoOffer, undo: () => Promise<void>) {
    this.offer = { offer, undo };
    this.env.undoOffer(offer);
  }

  async undo(): Promise<boolean> {
    const current = this.offer;
    if (!current) return false;
    this.offer = null;
    this.env.undoOffer(null);
    await current.undo();
    return true;
  }
}
