import * as SecureStore from 'expo-secure-store';

/**
 * Secrets live only here (MOB-SEC-05): Keychain on iOS (this device only, after first unlock so a
 * VoIP push can still refresh), Keystore-backed on Android. Never in MMKV, logs or Sentry.
 */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const SECURE_KEYS = {
  refreshToken: 'kora.refresh_token',
  deviceId: 'kora.device_id',
  cacheKey: 'kora.cache_key',
} as const;

export type SecureKey = (typeof SECURE_KEYS)[keyof typeof SECURE_KEYS];

export type SecureStorage = {
  get: (key: SecureKey) => Promise<string | null>;
  set: (key: SecureKey, value: string) => Promise<void>;
  remove: (key: SecureKey) => Promise<void>;
};

export const secureStorage: SecureStorage = {
  get: (key) => SecureStore.getItemAsync(key, OPTIONS),
  set: (key, value) => SecureStore.setItemAsync(key, value, OPTIONS),
  remove: (key) => SecureStore.deleteItemAsync(key, OPTIONS),
};
