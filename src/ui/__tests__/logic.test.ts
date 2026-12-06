import { statusTone } from '@/ui/Badge';
import { secondsLeft } from '@/ui/Countdown';
import { pickMaterial } from '@/ui/material';
import { deltaTone } from '@/ui/Metric';

describe('pickMaterial (MOB-TOK-51/60)', () => {
  it.each([
    [{ os: 'ios', glassAvailable: true, reduceTransparency: false }, 'glass'],
    [{ os: 'ios', glassAvailable: false, reduceTransparency: false }, 'blur'],
    [{ os: 'ios', glassAvailable: true, reduceTransparency: true }, 'solid'],
    [{ os: 'android', glassAvailable: false, reduceTransparency: false }, 'tonal'],
    [{ os: 'android', glassAvailable: false, reduceTransparency: true }, 'solid'],
  ])('%p → %s', (input, material) => expect(pickMaterial(input)).toBe(material));
});

describe('deltaTone is direction-aware (TOK-52)', () => {
  it('a rise is good when higher is better', () => expect(deltaTone(4, 'up')).toBe('verified'));
  it('a fall is good when lower is better', () => expect(deltaTone(-3, 'down')).toBe('verified'));
  it('a rise is bad when lower is better', () => expect(deltaTone(2, 'down')).toBe('critical'));
  it('no change is neutral', () => expect(deltaTone(0, 'up')).toBe('textMuted'));
});

describe('statusTone', () => {
  it('maps known statuses and fails neutral', () => {
    expect(statusTone('failed')).toBe('critical');
    expect(statusTone('in_progress')).toBe('info');
    expect(statusTone('something_new')).toBe('neutral');
    expect(statusTone(null)).toBe('neutral');
  });
});

describe('secondsLeft', () => {
  it('rounds up and never goes negative', () => {
    expect(secondsLeft(10_500, 0)).toBe(11);
    expect(secondsLeft(0, 5_000)).toBe(0);
  });
});

describe('stripFor', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { stripFor } = require('@/ui/ConnectionStrip') as typeof import('@/ui/ConnectionStrip');
  const fmt = () => '09:41';
  it('is silent when live, idle or connecting', () => {
    expect(stripFor('live', 0, fmt)).toBeNull();
    expect(stripFor('idle', 0, fmt)).toBeNull();
    expect(stripFor('connecting', 0, fmt)).toBeNull();
  });
  it('says when data went stale', () => {
    expect(stripFor('offline', 0, fmt)).toEqual({
      tone: 'degraded',
      message: "You're offline. Showing data as of 09:41.",
    });
    expect(stripFor('failed', 0, fmt)?.tone).toBe('critical');
    expect(stripFor('reconnecting', 0, fmt)?.tone).toBe('degraded');
  });
});
