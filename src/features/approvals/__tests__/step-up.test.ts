import type { DecideResult } from '../api';
import { approveFlow, rejectFlow, type StepUpDeps } from '../step-up';

jest.mock('expo-local-authentication', () => ({}));
jest.mock('@/api', () => ({}));
jest.mock('../api', () => ({}));

const refusedStepUp: DecideResult = { ok: false, stepUpRequired: true, message: 'That confirmation expired.' };

function deps(overrides: Partial<StepUpDeps> = {}): StepUpDeps & { issue: jest.Mock; decide: jest.Mock } {
  return {
    screenLock: jest.fn(async () => 'biometric' as const),
    authenticate: jest.fn(async () => 'ok' as const),
    issue: jest.fn(async () => 'token-1'),
    decide: jest.fn(async (): Promise<DecideResult> => ({ ok: true })),
    ...overrides,
  } as StepUpDeps & { issue: jest.Mock; decide: jest.Mock };
}

describe('approving on the phone', () => {
  it('Face ID, then a decide token, then the decision', async () => {
    const phone = deps();
    await expect(approveFlow(phone, 'Approve refund of ₦45,000')).resolves.toEqual({ ok: true });
    expect(phone.authenticate).toHaveBeenCalledWith('Approve refund of ₦45,000');
    expect(phone.issue).toHaveBeenCalledWith('biometric', 'approval.decide');
    expect(phone.decide).toHaveBeenCalledWith('token-1');
  });

  it('a phone with only a passcode steps up with the passcode', async () => {
    const phone = deps({ screenLock: async () => 'passcode' });
    await approveFlow(phone, 'Approve');
    expect(phone.issue).toHaveBeenCalledWith('device_passcode', 'approval.decide');
  });

  it('cancelling Face ID decides nothing', async () => {
    const phone = deps({ authenticate: async () => 'cancelled' });
    await expect(approveFlow(phone, 'Approve')).resolves.toMatchObject({ ok: false, reason: 'cancelled' });
    expect(phone.issue).not.toHaveBeenCalled();
  });

  it('no screen lock: approve on the web instead', async () => {
    const phone = deps({ screenLock: async () => 'none' });
    await expect(approveFlow(phone, 'Approve')).resolves.toMatchObject({ ok: false, reason: 'no-screen-lock' });
    expect(phone.authenticate).not.toHaveBeenCalled();
  });

  it('an expired token asks once more, then succeeds', async () => {
    const phone = deps();
    phone.decide.mockResolvedValueOnce(refusedStepUp);
    await expect(approveFlow(phone, 'Approve')).resolves.toEqual({ ok: true });
    expect(phone.authenticate).toHaveBeenCalledTimes(2);
    expect(phone.issue).toHaveBeenCalledTimes(2);
  });

  it('a refusal that is not about the step-up is shown as is', async () => {
    const phone = deps();
    phone.decide.mockResolvedValue({ ok: false, stepUpRequired: false, message: 'This user has already decided.' });
    await expect(approveFlow(phone, 'Approve')).resolves.toEqual({
      ok: false,
      reason: 'refused',
      message: 'This user has already decided.',
    });
    expect(phone.authenticate).toHaveBeenCalledTimes(1);
  });
});

describe('rejecting on the phone', () => {
  it('needs no Face ID: a reject-only token from the unlocked phone', async () => {
    const phone = deps();
    await expect(rejectFlow(phone)).resolves.toEqual({ ok: true });
    expect(phone.authenticate).not.toHaveBeenCalled();
    expect(phone.issue).toHaveBeenCalledWith('device_unlock', 'approval.reject');
  });

  it('a network failure says so', async () => {
    const phone = deps({ issue: jest.fn(async () => Promise.reject(new Error('Network request failed'))) });
    await expect(rejectFlow(phone)).resolves.toMatchObject({ ok: false, message: 'Network request failed' });
  });
});
