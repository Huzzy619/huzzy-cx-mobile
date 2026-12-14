import { isPersistable, qk } from '@/api/query-keys';

describe('Ask Kora memory and search (AK11)', () => {
  it('keeps memories and search results off the device', () => {
    expect(isPersistable(qk.assistantMemories('org-1'))).toBe(false);
    expect(isPersistable(qk.assistantThreadSearch('org-1', 'abandonment'))).toBe(false);
    // The conversation list itself still reads offline (ASK-MOB-50).
    expect(isPersistable(qk.assistantThreads('org-1'))).toBe(true);
  });
});
