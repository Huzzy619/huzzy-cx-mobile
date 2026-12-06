import * as Crypto from 'expo-crypto';

/**
 * Idempotency keys for mutations the phone may retry (MOB-BE-05): accept/reject offer, send message,
 * wrap-up, approve/reject, start intervention. One key per user action: TanStack retries call the
 * mutation function again with the same variables object, so the key is remembered per object.
 */
const keys = new WeakMap<object, string>();

export function idempotencyKeyFor(variables: object): string {
  let key = keys.get(variables);
  if (!key) {
    key = Crypto.randomUUID();
    keys.set(variables, key);
  }
  return key;
}

export function idempotencyHeaders(variables: object): { 'Idempotency-Key': string } {
  return { 'Idempotency-Key': idempotencyKeyFor(variables) };
}
