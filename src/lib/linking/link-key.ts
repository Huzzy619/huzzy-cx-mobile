import * as Crypto from 'expo-crypto';

import { prefsStorage } from '@/lib/storage/kv';

const KEY = 'linking.key';

/**
 * A random secret for this install (M13 security review). Links that do something rather than
 * open a screen (End call, Go available) carry it as `k=`, and only our own widgets and Live
 * Activities know it: any other app or web page can open `kora://…`, but can't end a call or
 * change someone's status with it. Shared with the widget extension through the snapshot.
 */
export function linkKey(): string {
  let key = prefsStorage.getString(KEY);
  if (!key) {
    key = Crypto.randomUUID().replace(/-/g, '');
    prefsStorage.set(KEY, key);
  }
  return key;
}
