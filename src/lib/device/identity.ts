import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';

import { SECURE_KEYS, secureStorage, type SecureStorage } from '@/lib/storage/secure';

let cached: string | null = null;

/**
 * The install id (MOB-SEC-01): a random UUID created on first launch and kept in secure store. It binds
 * this phone's refresh tokens on the server, so it survives sign-out; reinstalling makes a new one.
 */
export async function deviceId(storage: SecureStorage = secureStorage): Promise<string> {
  if (cached) return cached;
  let id = await storage.get(SECURE_KEYS.deviceId);
  if (!id) {
    id = Crypto.randomUUID();
    await storage.set(SECURE_KEYS.deviceId, id);
  }
  cached = id;
  return id;
}

/** Shown in Devices lists ("iPhone 16 Pro", "Pixel 8"). Model only — never the user-set device name. */
export function deviceName(): string {
  return (Device.modelName ?? Device.deviceName ?? 'Phone').slice(0, 120);
}

/** Test hook. */
export function resetDeviceIdCache() {
  cached = null;
}
