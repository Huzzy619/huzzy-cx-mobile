// node --test scripts/check-assistant-navigation.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadRegistry, mobileRoutes, navigationGaps, staleEntries } from './check-assistant-navigation.mjs';

test('every phone screen is registered for Ask Kora or excluded with a reason', () => {
  assert.deepEqual(navigationGaps(mobileRoutes(), loadRegistry()), []);
});

test('nothing registered points at a screen that no longer exists', () => {
  assert.deepEqual(staleEntries(mobileRoutes(), loadRegistry()), []);
});

test('a screen added without registering it is caught', () => {
  const routes = [...mobileRoutes(), '/(app)/settings/new-thing'];
  assert.deepEqual(navigationGaps(routes, loadRegistry()), ['/(app)/settings/new-thing']);
});

test('every exclusion says why', () => {
  assert.ok(loadRegistry().mobile_excluded.every((item) => item.reason.length > 5));
});
