import type { Paise } from './money';

/**
 * AWAITING_PIN is written before the bank's PIN screen opens. From that moment only the bank can say
 * how the payment ended: Rupeza may no longer decide by itself that it failed.
 */
export type PaymentStatus = 'CREATED' | 'AWAITING_PIN' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'DECLINED' | 'REVERSED';

export type FailureReason =
  | 'INSUFFICIENT_FUNDS'
  | 'PAYEE_BANK_UNAVAILABLE'
  | 'DECLINED_BY_BANK'
  | 'NETWORK_TIMEOUT'
  | 'NOT_AUTHORIZED'
  | 'EXPIRED';

export interface StatusEvent {
  status: PaymentStatus;
  at: number;
}

export interface Payment {
  id: string;
  direction: 'SENT' | 'RECEIVED';
  counterparty: { vpa: string; name: string; isMerchant: boolean };
  amount: Paise;
  note?: string;
  status: PaymentStatus;
  reason?: FailureReason;
  createdAt: number;
  updatedAt: number;
  accountId: string;
  /** Bank reference. Simulated references always begin with SIM. */
  bankReference?: string;
  timeline: StatusEvent[];
  simulated: boolean;
}

/**
 * The only legal moves. A late or replayed update can therefore never turn a
 * failure into a success, or reopen a settled payment.
 */
const NEXT: Record<PaymentStatus, readonly PaymentStatus[]> = {
  CREATED: ['AWAITING_PIN', 'PENDING', 'SUCCESS', 'FAILED', 'DECLINED'],
  AWAITING_PIN: ['PENDING', 'SUCCESS', 'FAILED', 'DECLINED', 'REVERSED'],
  PENDING: ['SUCCESS', 'FAILED', 'DECLINED', 'REVERSED'],
  SUCCESS: ['REVERSED'],
  FAILED: [],
  DECLINED: [],
  REVERSED: [],
};

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return NEXT[from].includes(to);
}

/** Settled means the app may stop asking. SUCCESS can still be reversed later by the bank. */
export function isSettled(status: PaymentStatus): boolean {
  return status !== 'CREATED' && !isInFlight(status);
}

/** Money may have moved and the outcome is not known yet. */
export function isInFlight(status: PaymentStatus): boolean {
  return status === 'AWAITING_PIN' || status === 'PENDING';
}

/** Applies a status, or returns the same payment untouched when the move is illegal or a repeat. */
export function transition(payment: Payment, to: PaymentStatus, at: number, reason?: FailureReason): Payment {
  if (!canTransition(payment.status, to)) return payment;
  return {
    ...payment,
    status: to,
    reason,
    updatedAt: at,
    timeline: [...payment.timeline, { status: to, at }],
  };
}
