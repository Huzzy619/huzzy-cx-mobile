import { createMMKV, type MMKV } from 'react-native-mmkv';

/**
 * Key-value storage. `prefs` holds non-sensitive preferences (unencrypted, survives logout).
 * Encrypted instances for caches and drafts are created in M02/M03 with a key from secure store.
 */
export const prefsStorage: MMKV = createMMKV({ id: 'kora.prefs' });

/** zustand `persist` adapter over an MMKV instance. */
export function zustandStorage(storage: MMKV) {
  return {
    getItem: (name: string) => storage.getString(name) ?? null,
    setItem: (name: string, value: string) => storage.set(name, value),
    removeItem: (name: string) => {
      storage.remove(name);
    },
  };
}
