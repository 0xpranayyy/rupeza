import { MAX_PAYMENT, MIN_PAYMENT, type Paise } from './money';
import type { PaymentStatus } from './payment';

/**
 * Every figure here is a reported NPCI or bank limit, not one we have read in the rules. The sponsor
 * bank must confirm them: docs/COMPLIANCE.md. A person's own bank may allow less, and it has the last word.
 */
export const DAILY = { amount: MAX_PAYMENT, payments: 20, balanceChecks: 50, accountLookups: 25 } as const;

/** Limits look back over the last 24 hours. They do not start again at midnight. */
export const LIMIT_WINDOW = 24 * 3_600_000;

export type LimitedUse = 'BALANCE_CHECK' | 'ACCOUNT_LOOKUP';
export const USES = {
  BALANCE_CHECK: { max: DAILY.balanceChecks, error: 'BALANCE_CHECK_LIMIT' },
  ACCOUNT_LOOKUP: { max: DAILY.accountLookups, error: 'ACCOUNT_LOOKUP_LIMIT' },
} as const satisfies Record<LimitedUse, { max: number; error: string }>;

/** What takes up the day's limit: money that left, or may have. Failed and returned payments give their room back. */
export const COUNTS_TOWARDS_LIMIT: readonly PaymentStatus[] = ['AWAITING_PIN', 'PENDING', 'SUCCESS'];

export interface Spend {
  amount: Paise;
  at: number;
}

/** Carries the limits as well as what was used, so they can change without an app update. */
export interface Allowance {
  /** The clock of whoever answered. The phone's own may be wrong. */
  asOf: number;
  amount: Paise;
  payments: number;
  recent: Spend[];
}

const within = (spends: readonly Spend[], now: number) => spends.filter((spend) => spend.at > now - LIMIT_WINDOW);
const total = (spends: readonly Spend[]) => spends.reduce((sum, spend) => sum + spend.amount, 0);

/** How much can be sent now. Zero when the number of payments has run out, whatever the amount left. */
export function leftToSend(allowance: Allowance): Paise {
  const recent = within(allowance.recent, allowance.asOf);
  if (recent.length >= allowance.payments) return 0 as Paise;
  return Math.max(0, allowance.amount - total(recent)) as Paise;
}

export const outOfPayments = (allowance: Allowance): boolean =>
  within(allowance.recent, allowance.asOf).length >= allowance.payments;

/** The first moment this amount would be allowed: `asOf` if now, null if it never would be. */
export function whenAllowed(allowance: Allowance, amount: number): number | null {
  // Room only ever appears when an earlier payment leaves the window.
  const moments = [allowance.asOf, ...allowance.recent.map((spend) => spend.at + LIMIT_WINDOW)]
    .filter((at) => at >= allowance.asOf)
    .sort((a, b) => a - b);
  const wanted = Math.max(amount, MIN_PAYMENT);
  return moments.find((asOf) => leftToSend({ ...allowance, asOf }) >= wanted) ?? null;
}

/** The error for a payment that does not fit, or null when it does. */
export function limitReached(allowance: Allowance, amount: number): 'DAILY_LIMIT' | 'DAILY_COUNT' | null {
  if (outOfPayments(allowance)) return 'DAILY_COUNT';
  return amount > leftToSend(allowance) ? 'DAILY_LIMIT' : null;
}
