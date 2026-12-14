import type { Persona } from '@/core/persona';
import type { MessageKey } from '@/i18n';
import type { Counts } from '@/stores/counts';
import type { IconName } from '@/ui';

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

export type TabSpec = { name: TabName; title: MessageKey; icon: IconName; badge?: keyof Counts };

export const TAB_SPECS: Record<TabName, TabSpec> = {
  desk: { name: 'desk', title: 'tab.desk', icon: 'desk', badge: 'offers' },
  floor: { name: 'floor', title: 'tab.floor', icon: 'floor' },
  home: { name: 'home', title: 'tab.home', icon: 'home' },
  approvals: { name: 'approvals', title: 'tab.approvals', icon: 'approvals', badge: 'approvals' },
  conversations: { name: 'conversations', title: 'tab.conversations', icon: 'conversations' },
  customers: { name: 'customers', title: 'tab.customers', icon: 'customers' },
  team: { name: 'team', title: 'tab.team', icon: 'team' },
  alerts: { name: 'alerts', title: 'tab.alerts', icon: 'alerts', badge: 'alerts' },
  me: { name: 'me', title: 'tab.me', icon: 'me' },
  billing: { name: 'billing', title: 'tab.billing', icon: 'billing' },
  ask: { name: 'ask', title: 'tab.ask', icon: 'ai' },
};

export const ALL_TABS = Object.keys(TAB_SPECS) as TabName[];

/**
 * Persona → tabs, landing first (navigation.md §2, MOB-IA-01/10). Four at most, plus Ask last for
 * supervisors, admins and owners (AK03, navigation.md MOB-IA-13); every tab's header also opens Ask Kora.
 * `unrecognised` gets none: the persona gate shows instead (MOB-IA-06).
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

/** Finance has a single screen: no tab bar (navigation.md §2). */
export function showsTabBar(persona: Persona): boolean {
  return tabsFor(persona).length > 1;
}
