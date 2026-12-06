import { deviceSessionIdOf, tokenClaims } from '@/lib/auth/claims';

const b64url = (value: object) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const token = (claims: object) => `h.${b64url(claims)}.sig`;

it('reads the dvc claim', () => {
  expect(deviceSessionIdOf(token({ sub: 'u', dvc: 'd-1' }))).toBe('d-1');
  expect(deviceSessionIdOf(token({ sub: 'u' }))).toBeNull();
});

it('tolerates garbage', () => {
  expect(tokenClaims(null)).toBeNull();
  expect(tokenClaims('nope')).toBeNull();
  expect(tokenClaims('a.%%%.c')).toBeNull();
});
