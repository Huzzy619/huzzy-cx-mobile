import { isDegraded, qualityLabel } from '@/core/call-quality';
import { maskCard, maskPII } from '@/core/pii';

describe('PII masking', () => {
  it('masks cards, 11-digit numbers and OTPs', () => {
    expect(maskCard('4111 1111 1111 1234')).toBe('•••• •••• •••• 1234');
    expect(maskPII('BVN 22212345678 on file')).toBe('BVN •••••••5678 on file');
    expect(maskPII('my otp: 482913')).toBe('my otp: ••••••');
    expect(maskPII('code 4821 expires soon')).toBe('code •••• expires soon');
  });
});

describe('call quality', () => {
  it('flags loss or round-trip past the thresholds', () => {
    expect(isDegraded({ loss: 0.01, rttMs: 120 })).toBe(false);
    expect(isDegraded({ loss: 0.05, rttMs: 120 })).toBe(true);
    expect(isDegraded({ loss: null, rttMs: 400 })).toBe(true);
  });

  it('labels the measurement', () => {
    expect(qualityLabel({ loss: null, rttMs: null })).toBe('Measuring audio…');
    expect(qualityLabel({ loss: 0.12, rttMs: 180 })).toBe('Poor audio · 12% loss · 180 ms');
  });
});
