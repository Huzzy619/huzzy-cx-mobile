import { resolveIncoming, takePendingLink } from '@/lib/linking';
import { useSession } from '@/stores/session';

jest.mock('@/lib/linking/link-key', () => ({ linkKey: () => 'test-key' }));
jest.mock('expo-constants', () => ({
  expoConfig: { scheme: 'kora-dev', extra: { webBaseUrl: 'https://app.kora.cx' } },
}));

beforeEach(() => {
  takePendingLink();
  useSession.setState({ status: 'signedOut', preview: false });
});

it('signed-out session links wait for sign-in', () => {
  expect(resolveIncoming('https://app.kora.cx/app/interactions/9')).toBe('/');
  expect(takePendingLink()).toBe('/conversations/9');
  expect(takePendingLink()).toBeNull();
});

it('signed-in links open directly; auth links never wait', () => {
  useSession.setState({ status: 'signedIn' });
  expect(resolveIncoming('https://app.kora.cx/app/interactions/9')).toBe('/conversations/9');
  useSession.setState({ status: 'signedOut' });
  expect(resolveIncoming('https://app.kora.cx/accept-invite?token=t')).toBe('/accept-invite?token=t');
  expect(takePendingLink()).toBeNull();
});

it('unmapped console pages open the web interstitial; foreign links are left alone', () => {
  expect(resolveIncoming('https://app.kora.cx/app/settings')).toBe(
    '/open-on-web?url=https%3A%2F%2Fapp.kora.cx%2Fapp%2Fsettings',
  );
  expect(resolveIncoming('kora-dev://app/notifications')).toBe('/');
  expect(resolveIncoming('https://elsewhere.example/x')).toBeNull();
});
