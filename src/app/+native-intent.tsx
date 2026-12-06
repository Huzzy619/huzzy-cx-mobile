import { resolveIncoming } from '@/lib/linking';

/** Rewrites universal / App Links and `kora://` URLs to app routes (MOB-IA-30…33). Never throws. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string | null {
  try {
    return resolveIncoming(path) ?? path;
  } catch {
    return '/';
  }
}
