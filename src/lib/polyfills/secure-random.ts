import { getRandomValues } from 'expo-crypto';

/**
 * Installs a cryptographically secure `crypto.getRandomValues` from expo-crypto (already a dependency,
 * so no new native module). The assistant SDK installs a Math.random fallback only when this global is
 * missing, so this module must run first: see the root index.ts.
 */
type CryptoGlobal = { crypto?: { getRandomValues?: typeof getRandomValues } };

const scope = globalThis as unknown as CryptoGlobal;
scope.crypto ??= {};
scope.crypto.getRandomValues ??= getRandomValues;
