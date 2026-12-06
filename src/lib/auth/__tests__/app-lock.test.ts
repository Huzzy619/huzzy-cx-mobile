import { shouldLock } from '@/lib/auth/app-lock';

jest.mock('expo-local-authentication', () => ({ SecurityLevel: { NONE: 0 } }));

describe('shouldLock', () => {
  const min = 60_000;
  it('never locks when lock is off', () => expect(shouldLock(0, 99 * min, null)).toBe(false));
  it('does not lock before the timeout', () => expect(shouldLock(0, 4 * min, 5)).toBe(false));
  it('locks at the timeout', () => expect(shouldLock(0, 5 * min, 5)).toBe(true));
  it('locks immediately when set to 0 minutes', () => expect(shouldLock(1000, 1000, 0)).toBe(true));
  it('ignores foregrounds without a background', () => expect(shouldLock(null, 9 * min, 1)).toBe(false));
});
