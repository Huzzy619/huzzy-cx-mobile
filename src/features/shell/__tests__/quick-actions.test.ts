import { quickActionsFor, type QuickActionInput } from '../quick-actions';

jest.mock('expo-quick-actions', () => ({ setItems: jest.fn(async () => undefined) }));
jest.mock('@/features/desk', () => ({ usePresence: jest.fn() }));

const base: QuickActionInput = { permissions: [], presence: null, approvals: null, canSearchCustomers: false };
const ids = (input: Partial<QuickActionInput>) => quickActionsFor({ ...base, ...input }).map((action) => action.id);

describe('quick actions', () => {
  it('agents get their status and customer search', () => {
    expect(ids({ presence: 'away', canSearchCustomers: true })).toEqual(['presence.available', 'search']);
    expect(ids({ presence: 'available', canSearchCustomers: true })).toEqual(['presence.away', 'search']);
  });

  it('supervisors get the floor and approvals with the count', () => {
    const actions = quickActionsFor({ ...base, permissions: ['floor:read', 'approvals:decide'], approvals: 3 });
    expect(actions.map((a) => a.id)).toEqual(['floor', 'approvals']);
    expect(actions[1]).toMatchObject({ subtitle: '3 waiting', params: { href: '/approvals' } });
    expect(quickActionsFor({ ...base, permissions: ['approvals:decide'], approvals: 0 })[0].subtitle).toBeNull();
  });

  it('status changes go through the Desk', () => {
    expect(quickActionsFor({ ...base, presence: 'offline' })[0].params.href).toBe('/desk?go=available');
  });

  it('never shows more than four', () => {
    const all = quickActionsFor({
      permissions: ['floor:read', 'approvals:decide'],
      presence: 'away',
      approvals: 1,
      canSearchCustomers: true,
    });
    expect(all).toHaveLength(4);
  });
});
