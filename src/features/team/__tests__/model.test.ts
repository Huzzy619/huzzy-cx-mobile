import type { Member } from '../api';
import { canSuspend, inviteLink, isValid, memberLine, sortMembers, validateInvite } from '../model';

const member = (over: Partial<Member>): Member => ({
  id: 'm1',
  email: 'ada@example.test',
  full_name: 'Ada Obi',
  role: 'agent',
  status: 'active',
  ...over,
});

describe('invite form validation', () => {
  it('needs a real email, a name and a known role', () => {
    expect(validateInvite({ email: 'ada@', fullName: ' ', role: 'boss' })).toEqual({
      email: 'Enter an email address like name@company.com.',
      fullName: 'Enter their name.',
      role: 'Choose a role.',
    });
  });

  it('accepts a complete invite, ignoring spaces around the email', () => {
    const errors = validateInvite({ email: '  ada@example.com ', fullName: 'Ada', role: 'supervisor' });
    expect(isValid(errors)).toBe(true);
  });

  it('owners are never invited from the phone', () => {
    expect(validateInvite({ email: 'a@b.co', fullName: 'A', role: 'owner' }).role).toBeDefined();
  });
});

describe('team list', () => {
  it('shows desk readiness for active people and invite status otherwise', () => {
    expect(memberLine(member({ presence: 'available' }))).toBe('Agent · Available');
    expect(memberLine(member({ status: 'invited', presence: null }))).toBe('Agent · Invited');
    expect(memberLine(member({ role: 'finance', presence: null }))).toBe('Finance approver');
  });

  it('puts active people first, then invites, then suspended', () => {
    const sorted = sortMembers([
      member({ id: 's', status: 'suspended', full_name: 'Zed' }),
      member({ id: 'i', status: 'invited', full_name: 'Bola' }),
      member({ id: 'b', full_name: 'Bayo' }),
      member({ id: 'a', full_name: 'Ada' }),
    ]);
    expect(sorted.map((row) => row.id)).toEqual(['a', 'b', 'i', 's']);
  });

  it('never suspends owners or yourself', () => {
    expect(canSuspend(member({}), 'me@example.test')).toBe(true);
    expect(canSuspend(member({ role: 'owner' }), 'me@example.test')).toBe(false);
    expect(canSuspend(member({}), 'ada@example.test')).toBe(false);
    expect(canSuspend(member({ status: 'invited' }), 'me@example.test')).toBe(false);
  });

  it('shares the same link the email carries', () => {
    expect(inviteLink('t o/k', 'https://app.kora.test')).toBe('https://app.kora.test/accept-invite?token=t%20o%2Fk');
  });
});
