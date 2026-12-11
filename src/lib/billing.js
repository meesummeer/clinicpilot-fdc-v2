import { ymdKarachi } from './format';

// Shared invoice math. An invoice's net cost and due amount are always
// derived, never stored, so a late discount/payment edit can't leave a
// stale "Due" figure lying around.

export function invoiceNet(invoice) {
  const cost = Number(invoice.cost) || 0;
  const discount = Number(invoice.discount) || 0;
  const lab = Number(invoice.lab_cost) || 0;
  return Math.max(cost - discount, 0) + lab;
}

export function invoicePaid(invoice, paymentsByInvoiceId) {
  const list = paymentsByInvoiceId.get(invoice.id) || [];
  return list.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

export function invoiceDue(invoice, paymentsByInvoiceId) {
  return Math.max(invoiceNet(invoice) - invoicePaid(invoice, paymentsByInvoiceId), 0);
}

export function invoiceStatus(invoice, paymentsByInvoiceId) {
  const net = invoiceNet(invoice);
  const paid = invoicePaid(invoice, paymentsByInvoiceId);
  if (paid <= 0) return 'unpaid';
  if (paid >= net) return 'paid';
  return 'partial';
}

export function groupPaymentsByInvoice(payments) {
  const map = new Map();
  for (const p of payments) {
    if (!map.has(p.invoice_id)) map.set(p.invoice_id, []);
    map.get(p.invoice_id).push(p);
  }
  return map;
}

// ---- Card fee ----
// A card payment carries a 1.4% fee ON TOP of the amount that goes toward the
// invoice: the patient is charged amount + fee, and only `amount` reduces what
// is due. Like everything else here the fee is derived from the payment row on
// every read and never stored, so it applies to every card payment, old and
// new. It is deliberately not part of invoicePaid/invoiceDue, and not part of
// Billings "Total Collected", which stays treatment money only. The Hub counts
// the fee on both sides instead (see cardFeeExpenseRows below).
// If the bank's rate ever changes, history would recalculate: switch this to a
// dated schedule before changing the number.
export const CARD_FEE_RATE = 0.014;

// Whole rupees, rounded per payment (half up), so a list of payments and the
// total of their fees always agree.
export function cardFee(payment) {
  if (payment?.payment_method !== 'card') return 0;
  const amount = Number(payment.amount) || 0;
  return amount > 0 ? Math.round(amount * CARD_FEE_RATE + 1e-9) : 0;
}

// What the patient actually pays on the card for this payment.
export function paymentCharged(payment) {
  return (Number(payment?.amount) || 0) + cardFee(payment);
}

export function totalCardFees(payments) {
  return payments.reduce((sum, p) => sum + cardFee(p), 0);
}

// ---- Card fee as an expense ----
// The clinic pays the bank the same fee the patient is charged, so every card
// payment also produces an expense. Like the fee itself it is derived on every
// read and NEVER inserted into `expenses`: one read-only row per Karachi day
// (category 'card_fee', auto: true), so editing or deleting a payment, or
// changing its method, moves the expense with it and nothing can go stale.
export function cardFeeExpenseRows(payments) {
  const byDay = new Map();
  for (const p of payments) {
    const fee = cardFee(p);
    if (!fee) continue;
    const day = ymdKarachi(p.paid_at);
    const row = byDay.get(day) || { id: `card-fee-${day}`, expense_date: day, category: 'card_fee', amount: 0, count: 0, auto: true };
    row.amount += fee;
    row.count += 1;
    byDay.set(day, row);
  }
  return Array.from(byDay.values()).map((r) => ({
    ...r,
    description: `Card fees on ${r.count} card payment${r.count === 1 ? '' : 's'}`,
  }));
}

// Real expenses plus the derived card-fee rows, newest day first.
export function withCardFeeExpenses(expenses, payments) {
  return [...expenses, ...cardFeeExpenseRows(payments)].sort((a, b) =>
    a.expense_date < b.expense_date ? 1 : a.expense_date > b.expense_date ? -1 : 0
  );
}
