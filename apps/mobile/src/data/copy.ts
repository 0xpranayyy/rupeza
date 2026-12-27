import {
  formatPaise,
  toUpiError,
  type FailureReason,
  type Payment,
  type PaymentStatus,
  type QrError,
  type UpiErrorCode,
} from '@rupeza/core';
import { formatMoment } from './time';

export interface Message {
  title: string;
  body: string;
}

const ERRORS: Record<UpiErrorCode, Message> = {
  OFFLINE: { title: 'You’re offline', body: 'Connect to the internet and try again. Nothing was sent.' },
  NETWORK_TIMEOUT: { title: 'That took too long', body: 'The network is slow. Try again in a moment.' },
  NOT_CONFIGURED: { title: 'Payments aren’t set up', body: 'This build has no payment provider installed.' },
  INVALID_PHONE: { title: 'Not a test number', body: 'Test mode only accepts the sample numbers listed below.' },
  INVALID_CODE: { title: 'Wrong code', body: 'Check the test code shown above and enter it again.' },
  CODE_EXPIRED: { title: 'That code has expired', body: 'Go back and request a new one.' },
  TOO_MANY_ATTEMPTS: { title: 'Too many wrong codes', body: 'Go back and request a new one.' },
  BINDING_FAILED: {
    title: 'We couldn’t check your SIM',
    body: 'The verification SMS didn’t arrive. Check your signal, then try again.',
  },
  DEVICE_NOT_BOUND: { title: 'This phone isn’t verified', body: 'Verify it again before you pay.' },
  NO_ACCOUNTS: { title: 'No account found', body: 'This bank has no account on your number. Try another bank.' },
  ACCOUNT_NOT_FOUND: { title: 'Account unavailable', body: 'That account is no longer linked. Choose another one.' },
  LAST_ACCOUNT: { title: 'This is your only account', body: 'Link another account before you remove this one.' },
  INVALID_VPA: { title: 'Check the UPI ID', body: 'It should look like name@rupezatest.' },
  VPA_NOT_FOUND: { title: 'No one uses that UPI ID', body: 'Check the spelling, or ask them for their code.' },
  VPA_NOT_SIMULATED: {
    title: 'That’s outside test mode',
    body: 'Rupeza can’t pay real UPI IDs yet. Use one ending in @rupezatest.',
  },
  VPA_TAKEN: { title: 'That UPI ID is taken', body: 'Try a different name.' },
  PRIMARY_VPA: { title: 'This is your main UPI ID', body: 'Make another one your main ID first.' },
  SELF_PAYMENT: { title: 'That’s your own UPI ID', body: 'Choose someone else to pay.' },
  INVALID_AMOUNT: { title: 'Enter at least ₹1', body: 'Payments start at ₹1.' },
  LIMIT_EXCEEDED: { title: 'Above the limit', body: 'One payment can be at most ₹1,00,000.' },
  ALREADY_STARTED: { title: 'Already started', body: 'Check its status before paying again.' },
  DUPLICATE_SUSPECTED: { title: 'Pay again?', body: 'You just paid them the same amount.' },
  IDEMPOTENCY_CONFLICT: { title: 'This payment changed', body: 'Go back and start it again. Nothing was sent.' },
  PAYMENT_NOT_FOUND: { title: 'Payment not found', body: 'It isn’t on this phone any more.' },
  SESSION_EXPIRED: { title: 'You’ve been signed out', body: 'Sign in again to carry on.' },
  UNKNOWN: { title: 'Something went wrong', body: 'Try again. If it keeps happening, check Help.' },
};

export const describeError = (error: unknown): Message => ERRORS[toUpiError(error).code];

export const QR_ERRORS: Record<QrError, Message> = {
  EMPTY: { title: 'Nothing in that code', body: 'Hold the camera steady and scan again.' },
  TOO_LONG: { title: 'Not a payment code', body: 'That code holds far more than a UPI payment.' },
  NOT_UPI: {
    title: 'Not a payment code',
    body: 'It leads somewhere else, so we haven’t opened it. Look for the shop’s UPI code.',
  },
  MALFORMED: { title: 'This code is damaged', body: 'Ask for a fresh code or their UPI ID.' },
  DUPLICATE_FIELD: {
    title: 'Don’t pay with this code',
    body: 'It names more than one payee, which can mean someone changed it. Ask for their UPI ID.',
  },
  MISSING_PAYEE: { title: 'No payee in this code', body: 'Ask for a fresh code or their UPI ID.' },
  INVALID_PAYEE: { title: 'The UPI ID in this code is wrong', body: 'Ask for a fresh code or their UPI ID.' },
  INVALID_AMOUNT: {
    title: 'The amount in this code is wrong',
    body: 'Ask for a fresh code, or pay their UPI ID and type the amount.',
  },
  UNSUPPORTED_CURRENCY: { title: 'Only rupees work here', body: 'This code asks for another currency.' },
};

export const STATUS_LABEL: Record<PaymentStatus, string> = {
  CREATED: 'Not approved',
  AWAITING_PIN: 'Pending',
  PENDING: 'Pending',
  SUCCESS: 'Paid',
  FAILED: 'Failed',
  DECLINED: 'Declined',
  REVERSED: 'Refunded',
};

const REASONS: Record<FailureReason, string> = {
  INSUFFICIENT_FUNDS: 'There isn’t enough money in this account. Nothing was taken.',
  PAYEE_BANK_UNAVAILABLE: 'Their bank isn’t responding. Nothing was taken.',
  DECLINED_BY_BANK: 'Your bank declined this payment. Nothing was taken.',
  NETWORK_TIMEOUT: 'The bank never received it. Nothing was taken.',
  NOT_AUTHORIZED: 'It wasn’t approved. Nothing was taken.',
  EXPIRED: 'It wasn’t approved in time. Nothing was taken.',
};

/** Says what happened to the money before anything else. */
export function describeOutcome(payment: Payment): Message {
  const name = payment.counterparty.name;
  switch (payment.status) {
    case 'SUCCESS':
      return payment.direction === 'RECEIVED'
        ? { title: 'Received', body: `From ${name}` }
        : { title: 'Paid', body: `${name} has the money.` };
    case 'AWAITING_PIN':
    case 'PENDING':
      return {
        title: 'Still going through',
        body: 'We’re waiting for the bank. Please don’t pay again: if it fails, any money taken comes back.',
      };
    case 'REVERSED':
      return {
        title: 'Money returned',
        body: `${name}’s bank couldn’t accept it, so the money is back in your account.`,
      };
    case 'CREATED':
      return { title: 'Not approved yet', body: 'Nothing has been taken.' };
    default:
      return {
        title: payment.status === 'DECLINED' ? 'Payment declined' : 'Payment failed',
        body: payment.reason ? REASONS[payment.reason] : 'Nothing was taken.',
      };
  }
}

/** Leads with the test notice, so a shared receipt can't be passed off as proof of payment. */
export function receiptText(payment: Payment): string {
  const received = payment.direction === 'RECEIVED';
  return [
    'TEST PAYMENT. No real money moved.',
    '',
    `${formatPaise(payment.amount)} ${received ? 'from' : 'to'} ${payment.counterparty.name}`,
    payment.counterparty.vpa,
    `${STATUS_LABEL[payment.status]}, ${formatMoment(payment.updatedAt)}`,
    payment.note ? `Note: ${payment.note}` : null,
    payment.bankReference ? `Test reference: ${payment.bankReference}` : null,
    '',
    'Sent from Rupeza',
  ]
    .filter((line) => line !== null)
    .join('\n');
}
