/**
 * Web URL → app route (design/navigation.md §4, MOB-IA-30…33). Paths confirmed against
 * huzzy-cx/src/app/** on 4 Dec 2026. Every link lands somewhere: unknown console paths open the
 * "Open on web" interstitial, never a dead end.
 */
export type LinkTarget =
  | { kind: 'route'; path: string; needsSession: boolean }
  | { kind: 'action'; action: LinkAction }
  | { kind: 'web'; url: string }
  | { kind: 'ignore' };

/**
 * Links that do something instead of opening a screen (the call Live Activity's End button, M12).
 * They, and the Desk's `go=` status change, need the install's link key (`k=`) on our own scheme:
 * links only navigate unless our widget sent them (M13 security review).
 */
export type LinkAction = 'call.end';
const ACTIONS: { pattern: RegExp; action: LinkAction }[] = [{ pattern: /^\/app\/call\/end\/?$/, action: 'call.end' }];

const ID = '([A-Za-z0-9-]{1,64})';

type Route = {
  pattern: RegExp;
  to: (m: RegExpMatchArray, q: URLSearchParams, trusted: boolean) => string;
  needsSession: boolean;
};

const ROUTES: Route[] = [
  { pattern: /^\/accept-invite\/?$/, to: (_m, q) => withQuery('/accept-invite', q, ['token']), needsSession: false },
  {
    pattern: /^\/reset-password\/?$/,
    to: (_m, q) => withQuery('/reset-password', q, ['token', 'email']),
    needsSession: false,
  },
  { pattern: /^\/verify-email\/?$/, to: (_m, q) => withQuery('/verify-email', q, ['email']), needsSession: false },
  { pattern: new RegExp(`^/app/interactions/${ID}/?$`), to: (m) => `/conversations/${m[1]}`, needsSession: true },
  { pattern: new RegExp(`^/app/customers/${ID}/?$`), to: (m) => `/customers/${m[1]}`, needsSession: true },
  { pattern: new RegExp(`^/app/supervisor/approvals/${ID}/?$`), to: (m) => `/approvals/${m[1]}`, needsSession: true },
  { pattern: /^\/app\/supervisor\/approvals\/?$/, to: () => '/approvals', needsSession: true },
  { pattern: new RegExp(`^/app/supervisor/qa-studio/${ID}/?$`), to: (m) => `/quality/${m[1]}`, needsSession: true },
  { pattern: /^\/app\/supervisor\/?$/, to: () => '/floor', needsSession: true },
  // `go=available` comes from the "my day" widget's button (M12); only trusted links keep it.
  {
    pattern: /^\/app\/workspace\/omnichannel\/?$/,
    to: (_m, q, trusted) => withQuery('/desk', q, trusted ? ['go'] : []),
    needsSession: true,
  },
  { pattern: /^\/app\/notifications\/?$/, to: () => '/notifications', needsSession: true },
  // Ask Kora plan pushes open the plan's conversation (AK07).
  { pattern: /^\/app\/ask\/?$/, to: (_m, q) => withQuery('/ask', q, ['thread']), needsSession: true },
  // Ask Kora plan pushes open the plan's conversation (AK07).
  { pattern: /^\/app\/ask\/?$/, to: (_m, q) => withQuery('/ask', q, ['thread']), needsSession: true },
  { pattern: /^\/app\/?$/, to: () => '/start', needsSession: true },
];

function withQuery(path: string, query: URLSearchParams, keep: string[]): string {
  const out = new URLSearchParams();
  keep.forEach((key) => {
    const value = query.get(key);
    if (value) out.set(key, value);
  });
  const qs = out.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * @param raw   the URL the OS handed us: `https://app.kora.cx/…`, `kora://…`, or a bare path
 * @param hosts web hosts we own (from config)
 * @param schemes custom schemes we own (`kora`, `kora-dev`, …) — notifications/widgets only (MOB-IA-32)
 * @param key   this install's link key; action links must carry it as `k=`
 */
export function linkTarget(raw: string, hosts: string[], schemes: string[], key = ''): LinkTarget {
  let url: URL;
  try {
    url = new URL(raw, 'app://local');
  } catch {
    return { kind: 'ignore' };
  }
  const scheme = url.protocol.replace(/:$/, '');
  let pathname = url.pathname;
  if (schemes.includes(scheme)) {
    // kora://app/interactions/1 → host "app" is part of the path
    pathname = `/${url.host}${url.pathname}`.replace(/\/+$/, '') || '/';
  } else if (scheme === 'http' || scheme === 'https') {
    if (!hosts.includes(url.host)) return { kind: 'ignore' };
  } else if (scheme !== 'app') {
    return { kind: 'ignore' };
  }
  const trusted = schemes.includes(scheme) && key !== '' && url.searchParams.get('k') === key;
  const action = ACTIONS.find((candidate) => candidate.pattern.test(pathname));
  if (action && schemes.includes(scheme)) {
    // Without the key it is someone else's link: open nothing rather than act.
    return trusted ? { kind: 'action', action: action.action } : { kind: 'ignore' };
  }
  for (const route of ROUTES) {
    const match = pathname.match(route.pattern);
    if (match)
      return { kind: 'route', path: route.to(match, url.searchParams, trusted), needsSession: route.needsSession };
  }
  if (pathname.startsWith('/app/') && (scheme === 'http' || scheme === 'https'))
    return { kind: 'web', url: url.toString() };
  return { kind: 'ignore' };
}
