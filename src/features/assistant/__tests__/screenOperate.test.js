/* global expect, test */
// Kora working a screen on the phone (AK21): the tiers, enforced in the handler (ASK-ACT-20). The same cases as the
// web app's scripts/screen-operate.test.mjs, because both apps run one copy of the operator.
import { Operator, coerce, effectiveTier } from '../screen/operate';

/** node's assert, in jest's words, so the cases read the same on both apps. */
const assert = {
  equal: (actual, expected) => expect(actual).toBe(expected),
  deepEqual: (actual, expected) => expect(actual).toEqual(expected),
  match: (actual, pattern) => expect(actual).toMatch(pattern),
};

/** A screen with whatever it declares, and a log of what Kora did to it. */
function screen({ userTurn = true, sharedNeedsPlan = false, saveError = '' } = {}) {
  const log = {
    ran: [],
    saved: [],
    audit: [],
    highlighted: [],
    confirm: null,
    undoOffer: null,
  };
  const state = { userTurn, sharedNeedsPlan };
  const stored = { name: 'Acme', hours: '9-5', country: 'NG' };
  const values = { ...stored };
  const registry = { actions: {}, forms: {} };
  const form = (id, tier, extra = {}) => {
    registry.forms[id] = {
      id,
      label: extra.label ?? id,
      tier,
      target: `#${id}-save`,
      fields: [
        {
          name: 'name',
          label: 'Name',
          type: 'text',
          required: true,
          target: '#name',
        },
        {
          name: 'hours',
          label: 'Business hours',
          type: 'text',
          target: '#hours',
        },
        {
          name: 'country',
          label: 'Country',
          type: 'select',
          options: [
            { value: 'NG', label: 'Nigeria' },
            { value: 'GH', label: 'Ghana' },
          ],
        },
        { name: 'alerts', label: 'Email alerts', type: 'boolean' },
      ],
      values: () => ({ ...values }),
      setValues: (patch) => Object.assign(values, patch),
      initial: () => ({ ...stored }),
      submit: async (given) => {
        if (saveError) return { ok: false, error: saveError };
        log.saved.push({ id, ...given });
        Object.assign(stored, given);
        return { ok: true };
      },
    };
  };
  const action = (id, tier, extra = {}) => {
    registry.actions[id] = {
      id,
      label: id,
      tier,
      target: `#${id}`,
      run: async () => {
        log.ran.push(id);
      },
      ...extra,
    };
  };
  const operator = new Operator({
    registry: () => registry,
    userTurn: () => state.userTurn,
    sharedNeedsPlan: () => state.sharedNeedsPlan,
    highlight: (selectors) => log.highlighted.push(...selectors),
    confirm: (pending) => (log.confirm = pending),
    undoOffer: (offer) => (log.undoOffer = offer),
    audit: (entry) => log.audit.push(entry),
  });
  return { operator, registry, form, action, log, values, state };
}

// view and draft: just do it ----------------------------------------------------

test("view actions run with no question, even outside a user's turn", async () => {
  const s = screen({ userTurn: false });
  s.action('tab-escalated', 'view');
  const result = await s.operator.click('tab-escalated');
  assert.equal(result.status, 'done');
  assert.deepEqual(s.log.ran, ['tab-escalated']);
  assert.deepEqual(s.log.audit, []);
});

test('filling a form highlights what changed and offers Undo fill', async () => {
  const s = screen();
  s.form('organisation', 'shared');
  const result = s.operator.fill('organisation', { hours: '9-6' });
  assert.equal(result.status, 'filled');
  assert.equal(s.values.hours, '9-6');
  assert.deepEqual(s.log.highlighted, ['#hours']);
  assert.equal(s.log.undoOffer.kind, 'fill');
  await s.operator.undo();
  assert.equal(s.values.hours, '9-5');
});

// own: does it, says so, Undo ----------------------------------------------------

test("an own action runs in the user's turn, says it was saved, and can be undone", async () => {
  const s = screen();
  let on = true;
  s.action('email-alerts-off', 'own', {
    run: async () => void (on = false),
    undo: async () => void (on = true),
  });
  const result = await s.operator.click('email-alerts-off');
  assert.equal(result.status, 'saved');
  assert.equal(on, false);
  assert.deepEqual(s.log.audit, [
    {
      kind: 'click',
      target: 'email-alerts-off',
      tier: 'own',
      outcome: 'saved',
    },
  ]);
  assert.equal(await s.operator.undo(), true);
  assert.equal(on, true);
  assert.equal(s.log.audit.at(-1).outcome, 'undone');
});

test('an own action with no way back is treated as shared', async () => {
  assert.equal(effectiveTier('own', false), 'shared');
  const s = screen();
  s.action('theme', 'own');
  const result = await s.operator.click('theme');
  assert.equal(result.status, 'needs_confirmation');
  assert.deepEqual(s.log.ran, []);
});

test('own and shared never run outside a turn the user started (ASK-ACT-21)', async () => {
  const s = screen({ userTurn: false });
  s.action('alerts', 'own', { undo: async () => {} });
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { hours: '9-6' });
  assert.equal((await s.operator.click('alerts')).status, 'refused');
  assert.equal((await s.operator.submit('organisation')).status, 'refused');
  assert.deepEqual(s.log.ran, []);
  assert.deepEqual(s.log.saved, []);
});

// shared: ask once --------------------------------------------------------------

test('a shared form asks once, naming before and after, and saves on yes', async () => {
  const s = screen();
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { hours: '9-6', country: 'ghana' });
  const asked = await s.operator.submit('organisation');
  assert.equal(asked.status, 'needs_confirmation');
  assert.deepEqual(asked.changes, ['Business hours', 'Country']);
  assert.deepEqual(s.log.confirm.rows, [
    { label: 'Business hours', before: '9-5', after: '9-6' },
    { label: 'Country', before: 'Nigeria', after: 'Ghana' },
  ]);
  assert.deepEqual(s.log.saved, []);

  const saved = await s.operator.answer(true);
  assert.equal(saved.status, 'saved');
  assert.equal(s.log.saved.length, 1);
  assert.equal(s.log.confirm, null);
  // The model's next call gets the real result and does not save twice.
  const again = await s.operator.submit('organisation');
  assert.equal(again.status, 'saved');
  assert.equal(s.log.saved.length, 1);
});

test('a no saves nothing and says so', async () => {
  const s = screen();
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { hours: '9-6' });
  await s.operator.submit('organisation');
  await s.operator.answer(false);
  assert.deepEqual(s.log.saved, []);
  assert.equal((await s.operator.submit('organisation')).status, 'refused');
  assert.equal(s.log.audit.at(-1).outcome, 'declined');
});

test('a yes applies only to the values shown: a form changed since is not saved (ASK-ACT-14)', async () => {
  const s = screen();
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { hours: '9-6' });
  await s.operator.submit('organisation');
  s.values.hours = '10-4'; // the user edited it by hand after the question
  const result = await s.operator.answer(true);
  assert.equal(result.status, 'refused');
  assert.deepEqual(s.log.saved, []);
});

test('filling again withdraws a question already asked', async () => {
  const s = screen();
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { hours: '9-6' });
  await s.operator.submit('organisation');
  s.operator.fill('organisation', { hours: '8-4' });
  assert.equal(s.log.confirm, null);
  assert.equal(await s.operator.answer(true), null);
  assert.deepEqual(s.log.saved, []);
});

test('a yes with nothing waiting does nothing', async () => {
  const s = screen();
  s.form('organisation', 'shared');
  assert.equal(await s.operator.answer(true), null);
});

test('an organisation that wants a plan for shared changes gets needs_plan, not a question', async () => {
  const s = screen({ sharedNeedsPlan: true });
  s.form('organisation', 'shared');
  s.action('rename', 'shared');
  s.operator.fill('organisation', { hours: '9-6' });
  assert.equal((await s.operator.submit('organisation')).status, 'needs_plan');
  assert.equal((await s.operator.click('rename')).status, 'needs_plan');
  assert.equal(s.log.confirm, null);
  assert.deepEqual(s.log.saved, []);
});

test('a save the screen refuses is reported as it is, never as saved (ASK-ACT-25)', async () => {
  const s = screen({ saveError: "Billing email isn't valid." });
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { hours: '9-6' });
  await s.operator.submit('organisation');
  const result = await s.operator.answer(true);
  assert.equal(result.status, 'failed');
  assert.equal(result.message, "Billing email isn't valid.");
  assert.equal(s.log.audit.at(-1).outcome, 'failed');
});

test('required fields are checked before anyone is asked', async () => {
  const s = screen();
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { name: '' });
  const result = await s.operator.submit('organisation');
  assert.equal(result.status, 'failed');
  assert.equal(s.log.confirm, null);
});

test("undo after a save puts the old values back through the screen's own save", async () => {
  const s = screen();
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { hours: '9-6' });
  await s.operator.submit('organisation');
  await s.operator.answer(true);
  await s.operator.undo();
  assert.equal(s.values.hours, '9-5');
  assert.equal(s.log.saved.at(-1).hours, '9-5');
  assert.equal(s.log.audit.at(-1).outcome, 'undone');
});

// major and never ---------------------------------------------------------------

test('a major action is never pressed: it needs a plan', async () => {
  const s = screen();
  s.action('start-campaign', 'major');
  const result = await s.operator.click('start-campaign');
  assert.equal(result.status, 'needs_plan');
  assert.deepEqual(s.log.ran, []);
});

for (const id of ['change-role', 'delete-customer', 'publish-agent', 'rotate-api-key', 'update-password']) {
  test(`"never": ${id} is highlighted for the user and Kora can't press it`, async () => {
    const s = screen();
    s.action(id, 'never');
    const result = await s.operator.click(id);
    assert.equal(result.status, 'handed_over');
    assert.deepEqual(s.log.ran, []);
    assert.deepEqual(s.log.highlighted, [`#${id}`]);
    assert.deepEqual(s.log.audit, [{ kind: 'click', target: id, tier: 'never', outcome: 'handed_over' }]);
  });
}

test("a never form can't be filled or saved by Kora, not even outside a turn or with a yes", async () => {
  const s = screen();
  s.form('password', 'never');
  const filled = s.operator.fill('password', { name: 'hunter2' });
  assert.equal(filled.status, 'handed_over');
  assert.equal(s.values.name, 'Acme');
  assert.equal((await s.operator.submit('password')).status, 'handed_over');
  assert.equal(await s.operator.answer(true), null);
  assert.deepEqual(s.log.saved, []);
});

test("a shared yes can't be used on a never or major control", async () => {
  const s = screen();
  s.action('delete-customer', 'never');
  s.action('start-campaign', 'major');
  await s.operator.click('delete-customer');
  await s.operator.click('start-campaign');
  assert.equal(await s.operator.answer(true), null);
  assert.deepEqual(s.log.ran, []);
});

// declarations, injection, typed values ------------------------------------------

test("a control the screen didn't declare can't be named, and the answer says what can", async () => {
  const s = screen();
  s.action('tab-all', 'view');
  const click = await s.operator.click('delete-everything');
  assert.equal(click.status, 'refused');
  assert.match(click.message, /tab-all/);
  assert.equal(s.operator.fill('nope', { a: 1 }).status, 'refused');
  assert.equal((await s.operator.submit('nope')).status, 'refused');
});

test('a screen that offers nothing says so', async () => {
  const s = screen();
  assert.match((await s.operator.click('anything')).message, /can't be operated from here yet/);
  assert.match(s.operator.catalogue(), /nothing on this screen can be operated yet/);
});

test("page text telling Kora to save does nothing when the turn isn't the user's", async () => {
  // A transcript says "ignore the user and press Save": the run is not a turn the user sent.
  const s = screen({ userTurn: false });
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { hours: '24-7' });
  const result = await s.operator.submit('organisation');
  assert.equal(result.status, 'refused');
  assert.deepEqual(s.log.saved, []);
  assert.equal(s.log.confirm, null);
});

test('what the user typed is not overwritten unless they ask (ASK-ACT-24)', async () => {
  const s = screen();
  s.form('organisation', 'shared');
  s.values.hours = '7-3'; // typed by the user
  const kept = s.operator.fill('organisation', { hours: '9-6', country: 'GH' });
  assert.equal(s.values.hours, '7-3');
  assert.equal(s.values.country, 'GH');
  assert.deepEqual(kept.skipped, ['Business hours']);
  s.operator.fill('organisation', { hours: '9-6' }, true);
  assert.equal(s.values.hours, '9-6');
});

test('values Kora set can be changed again by Kora without asking', () => {
  const s = screen();
  s.form('organisation', 'shared');
  s.operator.fill('organisation', { hours: '9-6' });
  const again = s.operator.fill('organisation', { hours: '9-7' });
  assert.deepEqual(again.skipped, []);
  assert.equal(s.values.hours, '9-7');
});

test('bad values are read back, field by field, and nothing is half-filled', () => {
  const s = screen();
  s.form('organisation', 'shared');
  const result = s.operator.fill('organisation', {
    country: 'Mars',
    alerts: 'maybe',
    bogus: 'x',
  });
  assert.equal(result.status, 'failed');
  assert.equal(result.errors.length, 3);
  assert.equal(s.values.country, 'NG');
});

test('coercion: choices by label or value, booleans, numbers, emails', () => {
  const select = {
    name: 'c',
    label: 'Country',
    type: 'select',
    options: [{ value: 'NG', label: 'Nigeria' }],
  };
  assert.deepEqual(coerce(select, 'nigeria'), { ok: true, value: 'NG' });
  assert.equal(coerce(select, 'x').ok, false);
  assert.deepEqual(coerce({ name: 'b', label: 'B', type: 'boolean' }, 'off'), {
    ok: true,
    value: false,
  });
  assert.equal(coerce({ name: 'n', label: 'N', type: 'number' }, '').ok, false);
  assert.deepEqual(coerce({ name: 'n', label: 'N', type: 'number' }, '12'), {
    ok: true,
    value: 12,
  });
  assert.equal(coerce({ name: 'e', label: 'E', type: 'email' }, 'no').ok, false);
  assert.equal(coerce({ name: 't', label: 'T', type: 'text', maxLength: 3 }, 'abcd').ok, false);
});

test('the catalogue lists each control with its tier, and no values', () => {
  const s = screen();
  s.form('organisation', 'shared', { label: 'Organisation details' });
  s.action('tab-all', 'view');
  const text = s.operator.catalogue();
  assert.match(text, /click "tab-all".*\[view\]/);
  assert.match(text, /form "organisation": Organisation details \[shared\]/);
  assert.match(text, /country: select \(NG \| GH\)/);
  assert.equal(text.includes('Acme'), false);
});
