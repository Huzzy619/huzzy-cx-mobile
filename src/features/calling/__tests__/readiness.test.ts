import { makerTips, readinessChecks, type ReadinessFacts } from '../readiness';

const ready: ReadinessFacts = {
  platform: 'android',
  notifications: true,
  microphone: true,
  callKit: false,
  voipRegistered: false,
  fullScreen: true,
  batteryUnrestricted: true,
};

describe('Make sure calls ring', () => {
  it('Android checks the lock screen and battery; all fine means no fixes', () => {
    const checks = readinessChecks(ready);
    expect(checks.map((c) => c.id)).toEqual(['notifications', 'microphone', 'fullScreen', 'battery']);
    expect(checks.every((c) => c.ok)).toBe(true);
  });

  it('each problem says what goes wrong and offers its fix', () => {
    const checks = readinessChecks({ ...ready, fullScreen: false, batteryUnrestricted: false });
    const battery = checks.find((c) => c.id === 'battery');
    expect(battery).toMatchObject({ ok: false, fix: 'battery' });
    expect(battery?.detail).toMatch(/delay rings/);
  });

  it('iOS checks CallKit, and explains a region without it', () => {
    const ios = { ...ready, platform: 'ios' as const };
    expect(readinessChecks({ ...ios, callKit: true, voipRegistered: true }).at(-1)).toMatchObject({
      id: 'callkit',
      ok: true,
    });
    expect(readinessChecks(ios).at(-1)?.detail).toMatch(/notifications instead/);
  });

  it('gives steps for phone makers with strict battery savers', () => {
    expect(makerTips('TECNO')[0]).toMatch(/Auto-start/);
    expect(makerTips('Xiaomi')).toHaveLength(3);
    expect(makerTips('Google')).toEqual([]);
    expect(makerTips(null)).toEqual([]);
  });
});
