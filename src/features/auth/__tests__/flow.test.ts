import { tokenFromLink } from '../api';
import { challengeFrom, methodLabel, usableMethods } from '../flow';

describe('challengeFrom', () => {
  it('returns null when no MFA is required', () => {
    expect(challengeFrom({ access_token: 'a', mfa_required: false } as never)).toBeNull();
  });

  it('keeps the temp token and methods', () => {
    const challenge = challengeFrom({
      access_token: '',
      mfa_required: true,
      temp_token: 't',
      methods: ['passkey', 'totp', 'email'],
      default_method: 'totp',
      masked_email: 'a•••@acme.test',
    } as never);
    expect(challenge).toMatchObject({ tempToken: 't', defaultMethod: 'totp' });
    expect(usableMethods(challenge!)).toEqual(['totp', 'email']);
    expect(methodLabel('email', challenge)).toBe('Email to a•••@acme.test');
  });
});

describe('tokenFromLink', () => {
  it.each([
    ['https://app.kora.cx/accept-invite?token=abc123', 'abc123'],
    ['https://app.kora.cx/reset-password?email=x&token=t%2Dz#top', 't-z'],
    ['  plain-token  ', 'plain-token'],
  ])('%s → %s', (input, token) => expect(tokenFromLink(input)).toBe(token));
});
