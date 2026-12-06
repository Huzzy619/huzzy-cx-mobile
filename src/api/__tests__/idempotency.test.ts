import { idempotencyKeyFor } from '@/api/idempotency';

let mockCounter = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockCounter}` }));

it('keeps one key per action across retries, a new key per action', () => {
  const action = { interactionId: 'i', body: 'hi' };
  expect(idempotencyKeyFor(action)).toBe(idempotencyKeyFor(action));
  expect(idempotencyKeyFor({ ...action })).not.toBe(idempotencyKeyFor(action));
});
