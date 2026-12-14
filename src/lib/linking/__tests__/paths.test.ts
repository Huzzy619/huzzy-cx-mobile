import { linkTarget } from '../paths';

const hosts = ['app.kora.cx'];
const schemes = ['kora'];
const KEY = 'k3y';
const t = (url: string) => linkTarget(url, hosts, schemes, KEY);

describe('linkTarget', () => {
  it.each([
    ['https://app.kora.cx/accept-invite?token=abc&utm=x', '/accept-invite?token=abc', false],
    ['https://app.kora.cx/reset-password?token=t&email=a%40b.c', '/reset-password?token=t&email=a%40b.c', false],
    ['https://app.kora.cx/verify-email?email=a%40b.c&next=/x', '/verify-email?email=a%40b.c', false],
    ['https://app.kora.cx/app/interactions/7f1c', '/conversations/7f1c', true],
    ['https://app.kora.cx/app/customers/42/', '/customers/42', true],
    ['https://app.kora.cx/app/supervisor/approvals/ab-12', '/approvals/ab-12', true],
    ['kora://app/ask?thread=th-1', '/ask?thread=th-1', true],
    ['kora://app/reports', '/reports/insights', true],
    ['https://app.kora.cx/app/supervisor/qa-studio/q1', '/quality/q1', true],
    ['https://app.kora.cx/app/supervisor', '/floor', true],
    ['https://app.kora.cx/app/workspace/omnichannel', '/desk', true],
    ['https://app.kora.cx/app/notifications', '/notifications', true],
    ['kora://app/interactions/9', '/conversations/9', true],
    ['/app/customers/5', '/customers/5', true],
  ])('%s → %s', (url, path, needsSession) => {
    expect(t(url)).toEqual({ kind: 'route', path, needsSession });
  });

  it('sends unknown console pages to the web interstitial', () => {
    expect(t('https://app.kora.cx/app/settings/billing')).toEqual({
      kind: 'web',
      url: 'https://app.kora.cx/app/settings/billing',
    });
  });

  it('ignores other hosts, other schemes and marketing pages', () => {
    expect(t('https://evil.example/app/interactions/1')).toEqual({ kind: 'ignore' });
    expect(t('javascript:alert(1)')).toEqual({ kind: 'ignore' });
    expect(t('https://app.kora.cx/pricing')).toEqual({ kind: 'ignore' });
    // Dot segments are normalised by URL first: this is /etc, not a console page.
    expect(t('https://app.kora.cx/app/interactions/../../etc')).toEqual({ kind: 'ignore' });
  });

  it('keeps go=available for the Desk only from our widget (with the link key)', () => {
    const desk = (path: string) => ({ kind: 'route', path, needsSession: true });
    expect(t('kora://app/workspace/omnichannel?go=available&from=widget&kind=day&k=k3y')).toEqual(
      desk('/desk?go=available'),
    );
    // Another app, a web page or an email: the link opens the Desk and changes nothing.
    expect(t('kora://app/workspace/omnichannel?go=available')).toEqual(desk('/desk'));
    expect(t('kora://app/workspace/omnichannel?go=available&k=wrong')).toEqual(desk('/desk'));
    expect(t('https://app.kora.cx/app/workspace/omnichannel?go=available&k=k3y')).toEqual(desk('/desk'));
  });

  it('treats the call Live Activity End button as an action, only on our scheme with the key', () => {
    expect(t('kora://app/call/end?k=k3y')).toEqual({ kind: 'action', action: 'call.end' });
    expect(t('kora://app/call/end')).toEqual({ kind: 'ignore' });
    expect(t('kora://app/call/end?k=guess')).toEqual({ kind: 'ignore' });
    expect(linkTarget('kora://app/call/end?k=', hosts, schemes, '')).toEqual({ kind: 'ignore' });
    expect(t('https://app.kora.cx/app/call/end')).toEqual({ kind: 'web', url: 'https://app.kora.cx/app/call/end' });
  });
});
