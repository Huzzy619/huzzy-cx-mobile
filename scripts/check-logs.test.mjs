// node --test scripts/check-logs.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findLogLeaks } from './check-logs.mjs';

test('flags console calls', () => {
  assert.equal(findLogLeaks(`console.log('hi')`).length, 1);
  assert.equal(findLogLeaks(`  console.warn(error)`).length, 1);
});

test('flags personal fields in diagnostics and Sentry', () => {
  assert.deepEqual(findLogLeaks('noteDiagnostic(`ring from ${call.from_number}`)'), [
    '1: noteDiagnostic includes .from_number',
  ]);
  assert.equal(findLogLeaks(`Sentry.addBreadcrumb({ category: 'x', data: { who: offer.customer_ref } })`).length, 1);
  assert.equal(findLogLeaks(`Sentry.captureMessage(\n  message.body,\n)`).length, 1);
});

test('allows ids, states and kinds', () => {
  assert.deepEqual(findLogLeaks('noteDiagnostic(`realtime: ${state}`)'), []);
  assert.deepEqual(findLogLeaks(`Sentry.addBreadcrumb({ category: 'call', message: 'ended', data: { reason } })`), []);
  assert.deepEqual(findLogLeaks(`const label = row.name; noteDiagnostic('opened')`), []);
});
