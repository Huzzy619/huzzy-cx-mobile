import type { Persona } from '@/core/persona';
import { tabsFor, type TabName } from '@/core/tabs';
import type { MessageKey } from '@/i18n';
import type { Counts } from '@/stores/counts';
import type { IconName } from '@/ui';

export { tabsFor, type TabName };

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

/** Finance has a single screen: no tab bar (navigation.md §2). */
export function showsTabBar(persona: Persona): boolean {
  return tabsFor(persona).length > 1;
}
