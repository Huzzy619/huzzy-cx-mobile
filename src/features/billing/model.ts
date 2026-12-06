import { formatDate, formatMoney } from '@/core/format';
import { enumLabel } from '@/core/labels';

import type { BillingSummary, Invoice } from './api';

/** "12,400 credits": plain units, never a raw number. */
export const creditsText = (balance: number) => `${balance.toLocaleString()} ${balance === 1 ? 'credit' : 'credits'}`;

/** Invoices are in minor units (kobo); the phone shows naira. */
export const invoiceAmount = (invoice: Invoice) => formatMoney(invoice.amount_cents / 100, invoice.currency);

const PAYMENT_WORD: Record<string, { label: string; tone: 'verified' | 'degraded' | 'critical' }> = {
  succeeded: { label: 'Paid', tone: 'verified' },
  pending: { label: 'Due', tone: 'degraded' },
  failed: { label: 'Payment failed', tone: 'critical' },
};

export const paymentBadge = (invoice: Invoice) =>
  PAYMENT_WORD[invoice.payment_status] ?? { label: 'Due', tone: 'degraded' as const };

export const invoiceLine = (invoice: Invoice) =>
  invoice.issued_on
    ? `Issued ${formatDate(invoice.issued_on, { day: 'numeric', month: 'short', year: 'numeric' })}`
    : '';

/** Usage bars: one per channel, the busiest first (the API already sorts). */
export function usageBars(summary: BillingSummary) {
  return (summary.usage ?? []).map((row) => ({
    key: row.channel,
    label: enumLabel('channel', row.channel),
    value: row.conversations,
  }));
}
