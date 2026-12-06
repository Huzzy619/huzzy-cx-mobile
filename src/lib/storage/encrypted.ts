import * as Crypto from 'expo-crypto';
import { createMMKV, type MMKV } from 'react-native-mmkv';

import { SECURE_KEYS, secureStorage, type SecureStorage } from '@/lib/storage/secure';

let instance: MMKV | null = null;

/**
 * Encrypted MMKV for the cached principal, query cache (M03) and drafts (MOB-ARCH-13, MOB-SEC-40).
 * The key is random per install and lives in secure store; sign-out clears this store.
 */
export async function encryptedStorage(storage: SecureStorage = secureStorage): Promise<MMKV> {
  if (instance) return instance;
  let key = await storage.get(SECURE_KEYS.cacheKey);
  if (!key) {
    // MMKV accepts up to 16 bytes of key material for AES-128.
    key = Crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    await storage.set(SECURE_KEYS.cacheKey, key);
  }
  instance = createMMKV({ id: 'kora.private', encryptionKey: key });
  return instance;
}

export async function wipeEncryptedStorage() {
  (await encryptedStorage()).clearAll();
}
