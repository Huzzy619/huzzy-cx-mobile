import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import type { Query } from '@tanstack/react-query';
import { persistQueryClient } from '@tanstack/react-query-persist-client';

import { isPersistable } from '@/api/query-keys';
import { encryptedStorage } from '@/lib/storage/encrypted';
import { useSession } from '@/stores/session';

import { queryClient } from './client';

/** Encrypted, allow-listed, 24h query cache (MOB-ARCH-13, MOB-QA-01). Sign-out wipes the store. */
export const PERSIST_MAX_AGE = 24 * 60 * 60_000;
const KEY = 'query-cache';

export function shouldPersist(query: Pick<Query, 'queryKey' | 'state'>): boolean {
  return query.state.status === 'success' && isPersistable(query.queryKey);
}

let unsubscribe: (() => void) | null = null;

/** Restores the cache (fast cold start) and keeps saving it. Call after sign-in is known. */
export async function startQueryPersistence(buster: string): Promise<void> {
  if (unsubscribe) return;
  const store = await encryptedStorage();
  const persister = createSyncStoragePersister({
    key: KEY,
    storage: {
      getItem: (key) => store.getString(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => void store.remove(key),
    },
    throttleTime: 2000,
  });
  const [stop, restored] = persistQueryClient({
    queryClient,
    persister,
    maxAge: PERSIST_MAX_AGE,
    buster,
    dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
  });
  unsubscribe = stop;
  await restored;
}

export function stopQueryPersistence() {
  unsubscribe?.();
  unsubscribe = null;
}

/**
 * Follows the session: persistence runs only for a real signed-in user, keyed (buster) by user,
 * organisation and app build. Switching organisation wipes the cache (MOB-ARCH-13).
 */
export function installQueryPersistence(appVersion: string) {
  let current: string | null = null;
  const follow = (s: ReturnType<typeof useSession.getState>) => {
    const next =
      s.status === 'signedIn' && !s.preview && s.principal
        ? `${s.principal.userId}:${s.principal.organisationId}:${appVersion}`
        : null;
    if (next === current) return;
    const switched = current !== null && next !== null;
    current = next;
    stopQueryPersistence();
    if (switched) queryClient.clear();
    if (next) void startQueryPersistence(next).catch(() => undefined);
  };
  useSession.subscribe(follow);
  follow(useSession.getState());
}
