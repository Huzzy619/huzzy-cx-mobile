import { canReveal, customerRows, nextCustomerPage } from '../api';

describe('customers', () => {
  it('reveal follows the recordings permission', () => {
    expect(canReveal(['interactions:record'])).toBe(true);
    expect(canReveal(['interactions:read'])).toBe(false);
    expect(canReveal(undefined)).toBe(false);
  });

  it('pages and de-duplicates', () => {
    const p1 = { items: [{ id: 'a' }, { id: 'b' }], page: 1, page_size: 2, count: 3 };
    const p2 = { items: [{ id: 'b' }, { id: 'c' }], page: 2, page_size: 2, count: 3 };
    expect(nextCustomerPage(p1 as never)).toBe(2);
    expect(nextCustomerPage(p2 as never)).toBeUndefined();
    expect(customerRows([p1, p2] as never).map((c) => c.id)).toEqual(['a', 'b', 'c']);
  });
});
