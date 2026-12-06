import Constants from 'expo-constants';
import { create } from 'zustand';

import { config } from '@/lib/config';
import { noteDiagnostic } from '@/lib/diagnostics';
import { Sentry } from '@/lib/telemetry/sentry';
import { useSession } from '@/stores/session';

import { linkKey } from './link-key';
import { linkTarget, type LinkAction } from './paths';

export { linkKey } from './link-key';
export { linkTarget, type LinkAction, type LinkTarget } from './paths';

const actionHandlers = new Map<LinkAction, () => string | null>();
/**
 * Features say what an action link does (calling: `call.end`), so lib never imports them. The
 * handler returns the screen to show afterwards; null opens the start screen.
 */
export function onLinkAction(action: LinkAction, handler: () => string | null) {
  actionHandlers.set(action, handler);
}

/** Widget taps by kind (M12 observability): `?from=widget&kind=queue`. */
function noteWidgetTap(raw: string) {
  try {
    const url = new URL(raw);
    if (url.searchParams.get('from') !== 'widget') return;
    const kind = url.searchParams.get('kind') ?? 'unknown';
    noteDiagnostic(`widget tap ${kind}`);
    Sentry.addBreadcrumb({ category: 'widget-tap', message: kind });
  } catch {
    // not a full URL: not from a widget
  }
}

/** A link opened while signed out (or before boot finished) waits here (MOB-IA-31). Memory only. */
export const usePendingLink = create<{ path: string | null }>(() => ({ path: null }));

export function takePendingLink(): string | null {
  const { path } = usePendingLink.getState();
  usePendingLink.setState({ path: null });
  return path;
}

function hosts(): string[] {
  try {
    return [new URL(config.webBaseUrl).host];
  } catch {
    return [];
  }
}

function schemes(): string[] {
  const scheme = Constants.expoConfig?.scheme;
  return Array.isArray(scheme) ? scheme : scheme ? [scheme] : [];
}

/**
 * For `+native-intent`: where an incoming URL should land right now. Session routes wait for
 * sign-in; console pages without an app screen go to the "Open on web" interstitial.
 */
export function resolveIncoming(raw: string): string | null {
  noteWidgetTap(raw);
  const target = linkTarget(raw, hosts(), schemes(), linkKey());
  if (target.kind === 'ignore') return null;
  if (target.kind === 'action') return actionHandlers.get(target.action)?.() ?? '/start';
  if (target.kind === 'web') return `/open-on-web?url=${encodeURIComponent(target.url)}`;
  if (!target.needsSession) return target.path;
  const { status, preview } = useSession.getState();
  if (status === 'signedIn' && !preview) return target.path;
  usePendingLink.setState({ path: target.path });
  return '/';
}
