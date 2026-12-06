/**
 * Ported from huzzy-cx/src/lib/roles.ts @ 8429c77 (research/mobile/00-decisions.md §5).
 * Dropped: landingForRole (web URLs). Mobile landing is the persona's first tab (MOB-IA-10).
 */
import type { Persona } from '@/core/persona';

const ROLE_PERSONA: Record<string, Persona> = {
  owner: 'owner',
  admin: 'admin',
  finance: 'finance',
  supervisor: 'supervisor',
  qa: 'supervisor',
  agent: 'agent',
};

export const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  supervisor: 'Supervisor',
  agent: 'Agent',
  qa: 'Quality analyst',
  finance: 'Finance approver',
};

export const INVITE_ROLES = ['admin', 'supervisor', 'agent', 'qa', 'finance'] as const;

export function personaForRole(role: string | null | undefined): Persona {
  // Fail closed (IA-02): an unknown or missing role never gets a workspace by default.
  if (!role) return 'unrecognised';
  return ROLE_PERSONA[role] ?? 'unrecognised';
}

export function roleLabel(role: string | null | undefined) {
  if (!role) return 'Member';
  return ROLE_LABEL[role] ?? role;
}

export function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
