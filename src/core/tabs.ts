import type { Persona } from '@/core/persona';

export type TabName =
  | 'desk'
  | 'floor'
  | 'home'
  | 'approvals'
  | 'conversations'
  | 'customers'
  | 'team'
  | 'alerts'
  | 'me'
  | 'billing'
  | 'ask';

/**
 * Persona → tabs, landing first (navigation.md §2, MOB-IA-01/10). Four at most, plus Ask last for
 * supervisors, admins and owners (AK03, navigation.md MOB-IA-13); every tab's header also opens Ask Kora.
 * `unrecognised` gets none: the persona gate shows instead (MOB-IA-06).
 *
 * Plain data, so the shell draws the bar from it and Ask Kora knows which screens a person can reach.
 */
export function tabsFor(persona: Persona, options: { deskAvailable?: boolean } = {}): TabName[] {
  switch (persona) {
    case 'agent':
      return ['desk', 'conversations', 'customers', 'me'];
    case 'supervisor':
      // Desk appears only while the supervisor is Available for desk work.
      return options.deskAvailable
        ? ['floor', 'approvals', 'conversations', 'desk', 'ask']
        : ['floor', 'approvals', 'conversations', 'ask'];
    case 'owner':
      return ['home', 'floor', 'approvals', 'conversations', 'ask'];
    case 'admin':
      return ['home', 'conversations', 'team', 'alerts', 'ask'];
    // Builder personas are web-first; on the phone they follow the workspace.
    case 'designer':
    case 'developer':
      return ['home', 'conversations', 'alerts'];
    case 'finance':
      return ['billing'];
    default:
      return [];
  }
}
