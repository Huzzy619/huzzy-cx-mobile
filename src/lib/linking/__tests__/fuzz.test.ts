/**
 * M13 security review: deep-link fuzzing. Thousands of generated links, hostile and malformed,
 * through the parser. Whatever comes in, a link may only open one of our screens (or the "Open
 * on web" page for our own host), and only our own widget can make it do something.
 */
import { linkTarget } from '../paths';

const HOSTS = ['app.kora.cx'];
const SCHEMES = ['kora'];
const KEY = 'k3y';

const ROUTE_PREFIXES = [
  '/accept-invite',
  '/reset-password',
  '/verify-email',
  '/conversations/',
  '/customers/',
  '/approvals',
  '/quality/',
  '/floor',
  '/desk',
  '/notifications',
  '/start',
];
const ALLOWED_QUERY = new Set(['token', 'email', 'go']);

/** Small seeded generator so a failure can be replayed. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PARTS = {
  scheme: ['https', 'http', 'kora', 'kora-dev', 'javascript', 'data', 'file', 'intent', 'app', 'KORA', 'HTTPS'],
  host: [
    'app.kora.cx',
    'evil.com',
    'app.kora.cx.evil.com',
    'app.kora.cx@evil.com',
    'APP.KORA.CX',
    '',
    'app',
    '127.0.0.1',
  ],
  segment: [
    'app',
    'interactions',
    'customers',
    'supervisor',
    'approvals',
    'qa-studio',
    'workspace',
    'omnichannel',
    'call',
    'end',
    'notifications',
    '..',
    '%2e%2e',
    '%2F',
    '%00',
    '<script>',
    'a'.repeat(80),
    '7f1c-22',
    'ünï',
    '',
  ],
  query: [
    'go=available',
    'go=away',
    `k=${KEY}`,
    'k=guess',
    'k=',
    'accept=a1',
    'token=abc',
    'email=a%40b.c',
    'next=//evil.com',
  ],
};

const NEAR_VALID = [
  'kora://app/call/end',
  'kora://app/workspace/omnichannel',
  'kora://app/supervisor',
  'https://app.kora.cx/app/interactions/7f1c-22',
  'https://app.kora.cx/app/billing',
  'https://app.kora.cx/app/settings/team/',
  'https://app.kora.cx/reset-password',
  'https://evil.com/app/call/end',
];

function generate(next: () => number): string {
  const pick = <T>(list: T[]) => list[Math.floor(next() * list.length)];
  const path = Array.from({ length: Math.floor(next() * 5) }, () => pick(PARTS.segment)).join('/');
  const query = Array.from({ length: Math.floor(next() * 3) }, () => pick(PARTS.query)).join('&');
  const shape = next();
  // A third start from a real link, so routes, actions and web pages are all exercised.
  if (shape > 0.66) return `${pick(NEAR_VALID)}${query ? `?${query}` : ''}`;
  if (shape < 0.1) return `/${path}${query ? `?${query}` : ''}`; // bare path
  if (shape < 0.15) return pick(['', ' ', '://', 'kora:', 'javascript:alert(1)', '%', '\u0000', 'https://']);
  return `${pick(PARTS.scheme)}://${pick(PARTS.host)}/${path}${query ? `?${query}` : ''}`;
}

function hasKey(raw: string) {
  try {
    return new URL(raw, 'app://local').searchParams.get('k') === KEY;
  } catch {
    return false;
  }
}

function ourScheme(raw: string) {
  return /^kora:/.test(raw);
}

describe('deep-link fuzzing', () => {
  const next = random(20261206);
  const links = Array.from({ length: 3000 }, () => generate(next));

  it.each([
    'javascript:alert(document.cookie)',
    'https://app.kora.cx@evil.com/app/interactions/1',
    'https://evil.com/app/interactions/1',
    'https://app.kora.cx.evil.com/app/call/end',
    'kora://app/interactions/../../../settings',
    'kora://app/call/end?k=',
    'intent://app/call/end#Intent;scheme=kora;end',
    `https://app.kora.cx/app/workspace/omnichannel?go=available&k=${KEY}`,
    'https://app.kora.cx/app/interactions/' + 'x'.repeat(5000),
  ])('hostile link %#', (raw) => {
    const target = linkTarget(raw, HOSTS, SCHEMES, KEY);
    expect(target.kind === 'action').toBe(false);
    if (target.kind === 'route') expect(target.path).not.toContain('go=');
  });

  it('never throws, and every result stays inside the app', () => {
    for (const raw of links) {
      const target = linkTarget(raw, HOSTS, SCHEMES, KEY);
      switch (target.kind) {
        case 'ignore':
          break;
        case 'action':
          expect({ raw, ok: ourScheme(raw) && hasKey(raw) }).toEqual({ raw, ok: true });
          break;
        case 'web': {
          const url = new URL(target.url);
          expect({ raw, host: url.host, protocol: url.protocol.startsWith('http') }).toEqual({
            raw,
            host: 'app.kora.cx',
            protocol: true,
          });
          break;
        }
        case 'route': {
          const [path, query = ''] = target.path.split('?');
          expect({ raw, known: ROUTE_PREFIXES.some((prefix) => path.startsWith(prefix)) }).toEqual({
            raw,
            known: true,
          });
          expect({ raw, path, clean: !/\.\.|\/\/|:|%|</.test(path) }).toEqual({ raw, path, clean: true });
          for (const name of new URLSearchParams(query).keys()) {
            expect({ raw, name, allowed: ALLOWED_QUERY.has(name) }).toEqual({ raw, name, allowed: true });
          }
          if (query.includes('go=')) {
            expect({ raw, trusted: ourScheme(raw) && hasKey(raw) }).toEqual({ raw, trusted: true });
          }
          break;
        }
        default:
          throw new Error(`Unexpected target for ${raw}`);
      }
    }
  });

  it('generated a useful spread of results', () => {
    const kinds = new Set(links.map((raw) => linkTarget(raw, HOSTS, SCHEMES, KEY).kind));
    expect([...kinds].sort()).toEqual(['action', 'ignore', 'route', 'web']);
  });
});
