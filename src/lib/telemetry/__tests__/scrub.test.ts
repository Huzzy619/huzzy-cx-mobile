import { scrubText, scrubValue } from '@/lib/telemetry/scrub';

describe('PII scrubbing for telemetry', () => {
  it('removes emails, phone-like numbers and tokens from text', () => {
    expect(scrubText('ada@kora.cx called +234 803 123 4471')).toBe('[email] called [number]');
    expect(scrubText('Authorization: Bearer abc.def-123')).toBe('Authorization: Bearer [token]');
    expect(scrubText('jwt eyJhbGciOi.eyJzdWIiOiIx.c2ln here')).toBe('jwt [token] here');
  });

  it('keeps short numbers such as status codes and durations', () => {
    expect(scrubText('HTTP 503 after 1200 ms')).toBe('HTTP 503 after 1200 ms');
  });

  it('redacts sensitive keys deeply', () => {
    expect(
      scrubValue({
        headers: { Authorization: 'Bearer x', 'X-Request-ID': 'r1' },
        body: { refresh_token: 't', note: 'ok' },
      }),
    ).toEqual({
      headers: { Authorization: '[redacted]', 'X-Request-ID': 'r1' },
      body: { refresh_token: '[redacted]', note: 'ok' },
    });
  });
});

describe('M02 auth fields', () => {
  it('redacts passwords, TOTP secrets and otpauth links', () => {
    const { scrubValue } = jest.requireActual('../scrub') as typeof import('../scrub');
    expect(
      scrubValue({
        current_password: 'a',
        new_password: 'b',
        secret: 'JBSWY3DP',
        otpauth_uri: 'otpauth://totp/x',
        device: 'ok',
      }),
    ).toEqual({
      current_password: '[redacted]',
      new_password: '[redacted]',
      secret: '[redacted]',
      otpauth_uri: '[redacted]',
      device: 'ok',
    });
  });
});
