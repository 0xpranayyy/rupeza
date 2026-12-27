import { formatPaise, type Paise, type Payment } from '@rupeza/core';
import { useTransactions } from './queries';

/** Settled payments this person has made to one address, newest first. */
export function pastTo(vpa: string, payments: readonly Payment[]): Payment[] {
  return payments.filter(
    (payment) => payment.counterparty.vpa === vpa && payment.direction === 'SENT' && payment.status === 'SUCCESS',
  );
}

/** Amounts worth offering again: the latest different ones, newest first. */
export const usualAmounts = (past: readonly Payment[]): Paise[] =>
  [...new Set(past.map((payment) => payment.amount))].slice(0, 3);

const NOTABLE = 1_000_00;
const FAR = 8;

/** A line to show before paying, when something about the payment deserves a second look. */
export function secondLook(amount: Paise, past: readonly Payment[]): string | null {
  if (past.length === 0) return 'This is your first payment to them here.';
  const most = Math.max(...past.map((payment) => payment.amount)) as Paise;
  if (amount >= NOTABLE && amount >= most * FAR)
    return `The most you’ve sent them before is ${formatPaise(most)}. Check for an extra zero.`;
  return null;
}

/** Null until the history has loaded, so nothing is claimed on a guess. */
export function usePast(vpa: string): Payment[] | null {
  const history = useTransactions({ search: vpa, limit: 20 });
  return history.data
    ? pastTo(
        vpa,
        history.data.pages.flatMap((page) => page.items),
      )
    : null;
}
