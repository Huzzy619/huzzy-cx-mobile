import type { Invoice } from '../api';
import { creditsText, invoiceAmount, paymentBadge, usageBars } from '../model';

const invoice: Invoice = {
  id: 'i1',
  number: 'KORA-001',
  amount_cents: 1_500_000,
  currency: 'NGN',
  payment_status: 'succeeded',
  issued_on: '2026-12-01',
  file_url: 'https://lago.example/i1.pdf',
};

describe('billing words', () => {
  it('shows credits in plain units', () => {
    expect(creditsText(12400)).toBe('12,400 credits');
    expect(creditsText(1)).toBe('1 credit');
  });

  it('shows invoice amounts in naira, not kobo', () => {
    expect(invoiceAmount(invoice)).toBe('₦15,000');
  });

  it('words payment status and treats unknown as due', () => {
    expect(paymentBadge(invoice)).toEqual({ label: 'Paid', tone: 'verified' });
    expect(paymentBadge({ ...invoice, payment_status: 'failed' }).tone).toBe('critical');
    expect(paymentBadge({ ...invoice, payment_status: 'other' }).label).toBe('Due');
  });

  it('labels usage by channel', () => {
    expect(
      usageBars({
        balance: 0,
        low_balance: true,
        low_balance_threshold: 100,
        period_start: '2026-12-01',
        usage: [{ channel: 'whatsapp', conversations: 3 }],
      }),
    ).toEqual([{ key: 'whatsapp', label: 'WhatsApp', value: 3 }]);
  });
});
