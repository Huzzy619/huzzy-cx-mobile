import type { ApprovalDetail, ApprovalSummary } from '../api';
import { actionLine, awaitingCount, decisionLine, groupPending, requesterLine, settledBy, timeLeft } from '../model';

const NOW = Date.parse('2026-12-05T12:00:00Z');
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

function approval(overrides: Partial<ApprovalSummary> = {}): ApprovalSummary {
  return {
    id: 'a1',
    reference: '4821-0937',
    code: 'refund',
    status: 'pending_approval',
    amount: '45000.00',
    currency: 'NGN',
    interaction_id: 'i1',
    created_at: at(-10),
    expires_at: at(120),
    initiated_by: 'user',
    initiator_name: 'Ada Obi',
    customer_name: 'Tunde',
    required_roles: ['supervisor'],
    awaiting_me: true,
    origin: 'desk',
    change: '',
    ...overrides,
  };
}

describe('approval words', () => {
  it('says what will happen and who asked', () => {
    expect(actionLine(approval())).toBe('Refund of ₦45,000');
    expect(requesterLine(approval())).toBe('Ada Obi');
    expect(requesterLine(approval({ initiated_by: 'ai_agent' }))).toBe('Kora AI');
  });

  it('counts down the time left', () => {
    expect(timeLeft(at(12), NOW)).toBe('12m left');
    expect(timeLeft(at(200), NOW)).toBe('3h 20m left');
    expect(timeLeft(at(-1), NOW)).toBe('Overdue');
    expect(timeLeft(null, NOW)).toBeNull();
  });
});

describe('the inbox', () => {
  it('puts what needs you first, soonest deadline first', () => {
    const groups = groupPending([
      approval({ id: 'late', expires_at: at(300) }),
      approval({ id: 'other', awaiting_me: false }),
      approval({ id: 'soon', expires_at: at(20) }),
    ]);
    expect(groups.needsYou.map((row) => row.id)).toEqual(['soon', 'late']);
    expect(groups.others.map((row) => row.id)).toEqual(['other']);
  });

  it('badges only what waits on you', () => {
    expect(awaitingCount([approval(), approval({ awaiting_me: false })])).toBe(1);
    expect(awaitingCount(undefined)).toBeNull();
  });
});

describe('decided elsewhere', () => {
  const decided: ApprovalDetail = {
    ...approval({ status: 'rejected', awaiting_me: false }),
    channel: 'whatsapp',
    conversation_summary: '',
    customer_verified: true,
    request_reason: '',
    decisions: [
      {
        approver_id: 'u2',
        approver_name: 'Bola Ade',
        role: 'supervisor',
        decision: 'rejected',
        decided_at: new Date(Date.now() - 2 * 60_000).toISOString(),
        reason: '',
        channel: 'app',
        step_up_method: 'biometric',
      },
    ],
  };

  it('names who settled it', () => {
    const settled = settledBy(decided);
    expect(settled && decisionLine(settled)).toMatch(/^Rejected by Bola/);
  });

  it('a waiting approval is not settled', () => {
    expect(settledBy({ ...decided, status: 'pending_approval' })).toBeNull();
  });
});

describe('Ask Kora approvals (AK08)', () => {
  it('shows the change and says it came through Ask Kora', () => {
    const step = approval({ origin: 'ask_kora', change: 'Add Ngozi to Billing', amount: '0.00' });
    expect(actionLine(step)).toBe('Add Ngozi to Billing');
    expect(requesterLine(step)).toBe('Ada Obi via Ask Kora');
  });
});
