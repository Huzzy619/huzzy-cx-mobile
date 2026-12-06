import * as Application from 'expo-application';
import { Platform } from 'react-native';

/**
 * `X-Kora-Client: mobile/<version> (<ios|android>)` — how the API recognises the app (MOB-SEC-01, MOB-BE-03).
 */
export function clientHeaderValue(
  version: string | null = Application.nativeApplicationVersion,
  platform: string = Platform.OS,
): string {
  return `mobile/${version ?? '0.0.0'} (${platform})`;
}
