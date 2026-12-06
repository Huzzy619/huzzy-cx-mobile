import * as WebBrowser from 'expo-web-browser';

import { config } from '@/lib/config';
import { noteDiagnostic } from '@/lib/diagnostics';
import { Sentry } from '@/lib/telemetry/sentry';

/** A console page, by its path ("/app/settings/billing"), on this build's web app. */
export function webUrl(path: string): string {
  return `${config.webBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;
}

/** The path part only: query strings can carry ids, and we count destinations, not records. */
export function destinationOf(path: string): string {
  return path.split('?')[0].replace(/\/[0-9a-f-]{8,}(?=\/|$)/gi, '/:id');
}

/**
 * "Edit on web" and "Top up on web" (M11): opens the console page in the in-app browser, signed in
 * through the browser's own session. Counted by destination so we learn which web-only areas
 * people want on the phone next (M11 §8).
 */
export async function openOnWeb(path: string): Promise<void> {
  Sentry.addBreadcrumb({ category: 'open-on-web', message: destinationOf(path) });
  noteDiagnostic(`open on web: ${destinationOf(path)}`);
  await WebBrowser.openBrowserAsync(webUrl(path));
}

/** A file the API links to (an invoice PDF) in the in-app browser. */
export async function openDocument(url: string): Promise<void> {
  await WebBrowser.openBrowserAsync(url);
}
