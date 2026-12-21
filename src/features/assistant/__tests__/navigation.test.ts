import { mobileAllows, navigablePages, resolveNavigation } from '../navigation';

const keys = (persona: Parameters<typeof navigablePages>[0]) => navigablePages(persona).map((page) => page.key);

describe('Ask Kora navigation (AK17)', () => {
  it('offers a supervisor their tabs and refuses the ones they do not have', () => {
    expect(keys('supervisor')).toEqual(expect.arrayContaining(['floor', 'approvals', 'conversations']));
    expect(keys('supervisor')).not.toContain('billing');
    const refused = resolveNavigation('billing', 'supervisor');
    expect(refused.ok).toBe(false);
    expect(refused.ok === false && refused.message).toMatch(/don't have access to Billing/);
  });

  it('gives finance the Billing screen only, and an unrecognised role nothing', () => {
    expect(keys('finance')).toEqual(['billing']);
    expect(keys('unrecognised')).toEqual([]);
    expect(mobileAllows('finance', '/(app)/reports')).toBe(false);
  });

  it('says a web-only page is on the web console, and refuses an invented one', () => {
    expect(resolveNavigation('webhooks', 'owner')).toEqual({
      ok: false,
      message: 'Webhooks is on the web console, not the phone app.',
    });
    expect(resolveNavigation('the_moon', 'owner').ok).toBe(false);
  });

  it('opens a screen the persona may use', () => {
    expect(resolveNavigation('reports', 'owner')).toEqual({ ok: true, route: '/(app)/reports', title: 'Reports' });
  });
});
