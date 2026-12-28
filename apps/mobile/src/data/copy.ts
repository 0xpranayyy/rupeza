import {
  formatPaise,
  leftToSend,
  limitReached,
  MIN_PAYMENT,
  toUpiError,
  whenAllowed,
  type Allowance,
  type FailureReason,
  type Paise,
  type Payment,
  type PaymentStatus,
  type QrError,
  type UpiErrorCode,
} from '@rupeza/core';
import { msg, t, type Unsaid } from '@/i18n';
import { formatLater, formatStamp } from './time';

export interface Message {
  title: string;
  body: string;
}

type Words = Record<keyof Message, Unsaid>;
const say = (words: Words): Message => ({ title: t(words.title), body: t(words.body) });

const ERRORS: Record<UpiErrorCode, Words> = {
  OFFLINE: { title: msg('You’re offline'), body: msg('Connect to the internet and try again. Nothing was sent.') },
  NETWORK_TIMEOUT: { title: msg('That took too long'), body: msg('The network is slow. Try again in a moment.') },
  NOT_CONFIGURED: { title: msg('Payments aren’t set up'), body: msg('This build has no payment provider installed.') },
  INVALID_PHONE: {
    title: msg('Not a test number'),
    body: msg('Test mode only accepts the sample numbers listed below.'),
  },
  INVALID_CODE: { title: msg('Wrong code'), body: msg('Check the test code shown above and enter it again.') },
  CODE_EXPIRED: { title: msg('That code has expired'), body: msg('Go back and request a new one.') },
  TOO_MANY_ATTEMPTS: { title: msg('Too many wrong codes'), body: msg('Go back and request a new one.') },
  BINDING_FAILED: {
    title: msg('We couldn’t check your SIM'),
    body: msg('The verification SMS didn’t arrive. Check your signal, then try again.'),
  },
  DEVICE_NOT_BOUND: { title: msg('This phone isn’t verified'), body: msg('Verify it again before you pay.') },
  NO_ACCOUNTS: {
    title: msg('No account found'),
    body: msg('This bank has no account on your number. Try another bank.'),
  },
  ACCOUNT_NOT_FOUND: {
    title: msg('Account unavailable'),
    body: msg('That account is no longer linked. Choose another one.'),
  },
  LAST_ACCOUNT: {
    title: msg('This is your only account'),
    body: msg('Link another account before you remove this one.'),
  },
  INVALID_VPA: { title: msg('Check the UPI ID'), body: msg('It should look like name@rupezatest.') },
  VPA_NOT_FOUND: {
    title: msg('No one uses that UPI ID'),
    body: msg('Check the spelling, or ask them for their code.'),
  },
  VPA_NOT_SIMULATED: {
    title: msg('That’s outside test mode'),
    body: msg('Rupeza can’t pay real UPI IDs yet. Use one ending in @rupezatest.'),
  },
  VPA_TAKEN: { title: msg('That UPI ID is taken'), body: msg('Try a different name.') },
  PRIMARY_VPA: { title: msg('This is your main UPI ID'), body: msg('Make another one your main ID first.') },
  SELF_PAYMENT: { title: msg('That’s your own UPI ID'), body: msg('Choose someone else to pay.') },
  INVALID_AMOUNT: { title: msg('Enter at least ₹1'), body: msg('Payments start at ₹1.') },
  LIMIT_EXCEEDED: { title: msg('Above the limit'), body: msg('One payment can be at most ₹1,00,000.') },
  DAILY_LIMIT: {
    title: msg('Daily limit reached'),
    body: msg('This would take you past what you can send in 24 hours. Nothing was sent.'),
  },
  DAILY_COUNT: {
    title: msg('Daily limit reached'),
    body: msg('You’ve made the most payments allowed in 24 hours. Nothing was sent.'),
  },
  BALANCE_CHECK_LIMIT: {
    title: msg('No checks left today'),
    body: msg('UPI apps can only ask your bank so many times in 24 hours. You can still pay.'),
  },
  ACCOUNT_LOOKUP_LIMIT: {
    title: msg('Too many searches today'),
    body: msg('UPI apps can only look for your accounts so many times in 24 hours. Try again tomorrow.'),
  },
  ALREADY_STARTED: { title: msg('Already started'), body: msg('Check its status before paying again.') },
  DUPLICATE_SUSPECTED: { title: msg('Pay again?'), body: msg('You just paid them the same amount.') },
  IDEMPOTENCY_CONFLICT: {
    title: msg('This payment changed'),
    body: msg('Go back and start it again. Nothing was sent.'),
  },
  PAYMENT_NOT_FOUND: { title: msg('Payment not found'), body: msg('It isn’t on this phone any more.') },
  SESSION_EXPIRED: { title: msg('You’ve been signed out'), body: msg('Sign in again to carry on.') },
  UNKNOWN: { title: msg('Something went wrong'), body: msg('Try again. If it keeps happening, check Help.') },
};

export const describeError = (error: unknown): Message => say(ERRORS[toUpiError(error).code]);

/** Why this much can't be sent now, and when it can. Null when it can. */
export function describeLimit(allowance: Allowance, amount: number): string | null {
  const least = Math.max(amount, MIN_PAYMENT);
  const reached = limitReached(allowance, least);
  if (!reached) return null;
  const at = whenAllowed(allowance, least);
  const when = at === null ? '' : formatLater(at, allowance.asOf);
  if (reached === 'DAILY_COUNT')
    return t('You’ve made {count} payments in 24 hours. You can pay again {when}.', {
      count: allowance.payments,
      when,
    });
  const left = leftToSend(allowance);
  if (left < MIN_PAYMENT)
    return t('You’ve sent {limit} in 24 hours. You can send more {when}.', {
      limit: formatPaise(allowance.amount),
      when,
    });
  const now = t('You can send up to {left} right now.', { left: formatPaise(left) });
  return at === null
    ? now
    : `${now} ${t('The full {amount} is possible {when}.', { amount: formatPaise(least as Paise), when })}`;
}

const QR_ERRORS: Record<QrError, Words> = {
  EMPTY: { title: msg('Nothing in that code'), body: msg('Hold the camera steady and scan again.') },
  TOO_LONG: { title: msg('Not a payment code'), body: msg('That code holds far more than a UPI payment.') },
  NOT_UPI: {
    title: msg('Not a payment code'),
    body: msg('It leads somewhere else, so we haven’t opened it. Look for the shop’s UPI code.'),
  },
  MALFORMED: { title: msg('This code is damaged'), body: msg('Ask for a fresh code or their UPI ID.') },
  DUPLICATE_FIELD: {
    title: msg('Don’t pay with this code'),
    body: msg('It names more than one payee, which can mean someone changed it. Ask for their UPI ID.'),
  },
  MISSING_PAYEE: { title: msg('No payee in this code'), body: msg('Ask for a fresh code or their UPI ID.') },
  INVALID_PAYEE: { title: msg('The UPI ID in this code is wrong'), body: msg('Ask for a fresh code or their UPI ID.') },
  INVALID_AMOUNT: {
    title: msg('The amount in this code is wrong'),
    body: msg('Ask for a fresh code, or pay their UPI ID and type the amount.'),
  },
  UNSUPPORTED_CURRENCY: { title: msg('Only rupees work here'), body: msg('This code asks for another currency.') },
};

export const describeQrError = (error: QrError): Message => say(QR_ERRORS[error]);

const STATUS_LABEL: Record<PaymentStatus, Unsaid> = {
  CREATED: msg('Not approved'),
  AWAITING_PIN: msg('Pending'),
  PENDING: msg('Pending'),
  SUCCESS: msg('Paid'),
  FAILED: msg('Failed'),
  DECLINED: msg('Declined'),
  REVERSED: msg('Refunded'),
};

export const statusLabel = (status: PaymentStatus): string => t(STATUS_LABEL[status]);

const REASONS: Record<FailureReason, Unsaid> = {
  INSUFFICIENT_FUNDS: msg('There isn’t enough money in this account. Nothing was taken.'),
  PAYEE_BANK_UNAVAILABLE: msg('Their bank isn’t responding. Nothing was taken.'),
  DECLINED_BY_BANK: msg('Your bank declined this payment. Nothing was taken.'),
  NETWORK_TIMEOUT: msg('The bank never received it. Nothing was taken.'),
  NOT_AUTHORIZED: msg('It wasn’t approved. Nothing was taken.'),
  EXPIRED: msg('It wasn’t approved in time. Nothing was taken.'),
};

/** Says what happened to the money before anything else. */
export function describeOutcome(payment: Payment): Message {
  const name = payment.counterparty.name;
  switch (payment.status) {
    case 'SUCCESS':
      return payment.direction === 'RECEIVED'
        ? { title: t('Received'), body: t('From {name}', { name }) }
        : { title: t('Paid'), body: t('{name} has the money.', { name }) };
    case 'AWAITING_PIN':
    case 'PENDING':
      return {
        title: t('Checking with your bank'),
        body: t('Don’t pay again yet. If it fails, any money taken comes back.'),
      };
    case 'REVERSED':
      return {
        title: t('Money returned'),
        body: t('{name}’s bank couldn’t accept it, so the money is back in your account.', { name }),
      };
    case 'CREATED':
      return { title: t('Not approved yet'), body: t('Nothing has been taken.') };
    default:
      return {
        title: t('Not paid'),
        body: payment.reason ? t(REASONS[payment.reason]) : t('Nothing was taken.'),
      };
  }
}

/** Leads with the test notice, so a shared receipt can't be passed off as proof of payment. */
export function receiptText(payment: Payment): string {
  const received = payment.direction === 'RECEIVED';
  return [
    t('TEST PAYMENT. No real money moved.'),
    '',
    t(received ? '{amount} from {name}' : '{amount} to {name}', {
      amount: formatPaise(payment.amount),
      name: payment.counterparty.name,
    }),
    payment.counterparty.vpa,
    `${statusLabel(payment.status)}, ${formatStamp(payment.updatedAt)}`,
    payment.note ? `${t('Note')}: ${payment.note}` : null,
    payment.bankReference ? `${t('Test reference')}: ${payment.bankReference}` : null,
    '',
    t('Sent from Rupeza'),
  ]
    .filter((line) => line !== null)
    .join('\n');
}
