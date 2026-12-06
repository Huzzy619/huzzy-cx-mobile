import { enumLabel } from '@/core/labels';
import { INVITE_ROLES, roleLabel } from '@/core/roles';

import type { Member } from './api';

export type InviteForm = { email: string; fullName: string; role: string };
export type InviteErrors = Partial<Record<keyof InviteForm, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Checked on the phone so people fix typos before sending; the API checks again. */
export function validateInvite(form: InviteForm): InviteErrors {
  const errors: InviteErrors = {};
  if (!EMAIL.test(form.email.trim())) errors.email = 'Enter an email address like name@company.com.';
  if (!form.fullName.trim()) errors.fullName = 'Enter their name.';
  if (!(INVITE_ROLES as readonly string[]).includes(form.role)) errors.role = 'Choose a role.';
  return errors;
}

export const isValid = (errors: InviteErrors) => Object.keys(errors).length === 0;

/** The same link the invitation email carries; opens the app if it's installed. */
export function inviteLink(token: string, webBaseUrl: string): string {
  return `${webBaseUrl}/accept-invite?token=${encodeURIComponent(token)}`;
}

export function inviteMessage(organisationName: string, link: string): string {
  return `You're invited to join ${organisationName} on Kora. Accept here: ${link}`;
}

const STATUS_WORD: Record<string, string> = { invited: 'Invited', suspended: 'Suspended', offboarded: 'Left' };

/** "Agent · Available" — role, then whether they're ready at the desk, or their invite status. */
export function memberLine(member: Member): string {
  const parts = [roleLabel(member.role)];
  if (STATUS_WORD[member.status]) parts.push(STATUS_WORD[member.status]);
  else if (member.presence) parts.push(enumLabel('presence', member.presence));
  return parts.join(' · ');
}

/** Active people first (by name), then pending invites, then suspended. */
export function sortMembers(members: Member[]): Member[] {
  const rank: Record<string, number> = { active: 0, invited: 1, suspended: 2 };
  return [...members].sort(
    (a, b) =>
      (rank[a.status] ?? 3) - (rank[b.status] ?? 3) || (a.full_name || a.email).localeCompare(b.full_name || b.email),
  );
}

/** Owners can't be suspended from the phone, and nobody suspends themselves. */
export function canSuspend(member: Member, myEmail: string | undefined): boolean {
  return member.status === 'active' && member.role !== 'owner' && member.email !== myEmail;
}

export const ROLE_CHOICES = INVITE_ROLES.map((role) => ({ value: role, label: roleLabel(role) }));
