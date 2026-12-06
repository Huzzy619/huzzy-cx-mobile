import { callTitle, lockScreenCall } from '../lock-screen';
import { initialCall, type CallState } from '../machine';

jest.mock('@modules/kora-ring', () => ({ KoraRing: { showOngoingCall: jest.fn() } }));
jest.mock('@modules/kora-widgets', () => ({ KoraWidgets: {} }));
jest.mock('../manager', () => ({ hangUp: jest.fn(), useCall: { subscribe: jest.fn(), getState: jest.fn() } }));
jest.mock('@/lib/linking', () => ({ onLinkAction: jest.fn() }));

const call = {
  interactionId: 'i1',
  assignmentId: 'a1',
  label: 'Adaeze Okafor',
  queueName: 'Billing',
} as CallState['call'];

describe('the call on the lock screen', () => {
  it('has a generic title, never the caller', () => {
    expect(callTitle('Billing')).toBe('Billing call');
    expect(callTitle(null)).toBe('Customer call');
  });

  it('shows only once connected, with timer start and mute state', () => {
    const active: CallState = { ...initialCall, phase: 'active', call, uuid: 'u1', connectedAt: 1000, muted: true };
    expect(lockScreenCall(active)).toEqual({
      uuid: 'u1',
      title: 'Billing call',
      startedAt: 1000,
      muted: true,
      onHold: false,
    });
    expect(JSON.stringify(lockScreenCall(active))).not.toContain('Adaeze');
    expect(lockScreenCall({ ...active, phase: 'reconnecting' })).not.toBeNull();
    expect(lockScreenCall({ ...active, phase: 'ringing' })).toBeNull();
    expect(lockScreenCall({ ...active, phase: 'ended' })).toBeNull();
    expect(lockScreenCall({ ...active, connectedAt: null })).toBeNull();
  });
});
