import { personaForRole } from '@/core/roles';
import { ALL_TABS, showsTabBar, tabsFor } from '../tabs';
import { badgeText } from '@/stores/counts';

describe('tabsFor', () => {
  it.each([
    ['agent', ['desk', 'conversations', 'customers', 'me']],
    ['supervisor', ['floor', 'approvals', 'conversations', 'ask']],
    ['qa', ['floor', 'approvals', 'conversations', 'ask']],
    ['owner', ['home', 'floor', 'approvals', 'conversations', 'ask']],
    ['admin', ['home', 'conversations', 'team', 'alerts', 'ask']],
    ['finance', ['billing']],
  ])('%s gets its tab set, landing first', (role, tabs) => {
    expect(tabsFor(personaForRole(role))).toEqual(tabs);
  });

  it('adds Desk for a supervisor who is Available for desk work', () => {
    expect(tabsFor('supervisor', { deskAvailable: true })).toEqual([
      'floor',
      'approvals',
      'conversations',
      'desk',
      'ask',
    ]);
  });

  it.each([null, undefined, '', 'janitor'])('fails closed for role %p (no tabs, persona gate)', (role) => {
    expect(tabsFor(personaForRole(role))).toEqual([]);
  });

  it('never exceeds four tabs plus Ask, and only uses known tabs', () => {
    for (const persona of ['agent', 'supervisor', 'owner', 'admin', 'designer', 'developer', 'finance'] as const) {
      const tabs = tabsFor(persona, { deskAvailable: true });
      expect(tabs.filter((tab) => tab !== 'ask').length).toBeLessThanOrEqual(4);
      for (const tab of tabs) expect(ALL_TABS).toContain(tab);
    }
  });

  it('gives the Ask tab, last, only to supervisors, admins and owners (AK03)', () => {
    for (const persona of ['supervisor', 'owner', 'admin'] as const) {
      expect(tabsFor(persona).at(-1)).toBe('ask');
    }
    for (const persona of ['agent', 'designer', 'developer', 'finance'] as const) {
      expect(tabsFor(persona)).not.toContain('ask');
    }
  });

  it('hides the tab bar only for single-screen personas', () => {
    expect(showsTabBar('finance')).toBe(false);
    expect(showsTabBar('agent')).toBe(true);
  });
});

describe('badgeText', () => {
  it.each([
    [null, undefined],
    [0, undefined],
    [-1, undefined],
    [3, '3'],
    [120, '99+'],
  ])('%p → %p', (count, text) => expect(badgeText(count)).toBe(text));
});
