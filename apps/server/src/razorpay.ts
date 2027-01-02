import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { findTestPayee, paise, type FailureReason } from '@rupeza/core';
import type { BankRecord, GatewayPayment, GatewayReply, PspGateway } from './gateway';

/**
 * RazorpayX in test mode, standing in for the bank. A payment here is a payout from a made-up balance to a
 * UPI ID, and a person moves it to its next state on Razorpay's dashboard. No real money exists in test mode.
 *
 * This is for testing only. A payout sends a business's own money, so it can never be how one person pays
 * another: that needs the UPI app route through a sponsor bank. Test and live share one address, so the
 * `rzp_test_` check in the settings is what keeps this away from real money.
 *
 * Written from https://razorpay.com/docs/api/x and https://razorpay.com/docs/x/dashboard/test-mode
 */
const API = 'https://api.razorpay.com/v1';
const PAGE = 100;

const payout = z.object({
  id: z.string().startsWith('pout_'),
  amount: z.number().int(),
  status: z.string(),
  status_details: z.object({ source: z.string().nullish(), reason: z.string().nullish() }).nullish().catch(null),
});
const withId = z.object({ id: z.string().min(1) });
const transaction = z.object({
  id: z.string().startsWith('txn_'),
  debit: z.number().int(),
  // A number in the list, and text when one line is fetched.
  created_at: z.coerce.number().int(),
  // The list leaves this empty for payouts. Fetching the line fills it in.
  source: z.looseObject({ entity: z.string() }).nullable(),
});
const debitedPayout = z.object({
  id: z.string().startsWith('pout_'),
  amount: z.number().int(),
  status: z.string(),
  // Razorpay sends an empty list when there are no notes.
  notes: z.object({ payment: z.string().optional() }).catch({}),
});
const listOf = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) });

export interface RazorpayKeys {
  keyId: string;
  keySecret: string;
  accountNumber: string;
}

/** Razorpay answered, and said no. Any other failure leaves the outcome unknown. */
class Refused extends Error {}

export class RazorpaySandboxGateway implements PspGateway {
  constructor(
    private readonly keys: RazorpayKeys,
    private readonly request: typeof fetch = fetch,
  ) {
    if (!keys.keyId.startsWith('rzp_test_')) throw new Error('Only Razorpay test keys are accepted.');
  }

  async submit({ id, payeeVpa, amount }: GatewayPayment, signal: AbortSignal): Promise<GatewayReply> {
    try {
      // Razorpay returns the existing contact and account when the details are the same.
      const contact = withId.parse(
        await this.call('POST', '/contacts', signal, { name: findTestPayee(payeeVpa)?.name ?? 'Test payee' }),
      );
      const account = withId.parse(
        await this.call('POST', '/fund_accounts', signal, {
          account_type: 'vpa',
          contact_id: contact.id,
          vpa: { address: payeeVpa },
        }),
      );
      const sent = await this.call(
        'POST',
        '/payouts',
        signal,
        {
          account_number: this.keys.accountNumber,
          fund_account_id: account.id,
          amount,
          currency: 'INR',
          mode: 'UPI',
          purpose: 'payout',
          queue_if_low_balance: false,
          reference_id: id,
          notes: { payment: id },
        },
        // Our own payment ID, so sending the same payment again can never make a second payout.
        { 'X-Payout-Idempotency': id },
      );
      return this.reply(payout.parse(sent), amount);
    } catch (error) {
      // Without an answer, a timeout above all, the payment might have gone through.
      if (!(error instanceof Refused)) throw error;
      // Razorpay also refuses an ID it has already used, and then the first payout still stands.
      const existing = await this.find(id, signal);
      return existing ? this.reply(existing) : { status: 'FAILED', reason: 'DECLINED_BY_BANK' };
    }
  }

  async status(paymentId: string, signal: AbortSignal): Promise<GatewayReply> {
    const found = await this.find(paymentId, signal);
    // Not there yet is not the same as failed.
    return found ? this.reply(found) : { status: 'PENDING' };
  }

  /** Only Rupeza's made-up payees. Test mode can't look up a real name at a bank. */
  async resolvePayee(vpa: string) {
    const payee = findTestPayee(vpa);
    return payee ? { name: payee.name } : null;
  }

  /** From the account's own statement, not the payout list, so it is a second opinion. */
  async records(from: number, to: number, signal: AbortSignal): Promise<readonly BankRecord[]> {
    const records: BankRecord[] = [];
    for (let skip = 0; ; skip += PAGE) {
      const query = new URLSearchParams({
        account_number: this.keys.accountNumber,
        from: String(Math.floor(from / 1000)),
        to: String(Math.ceil(to / 1000)),
        count: String(PAGE),
        skip: String(skip),
      });
      const { items } = listOf(transaction).parse(await this.call('GET', `/transactions?${query}`, signal));
      for (const { id, debit, created_at, source: listed } of items) {
        const at = created_at * 1000;
        // Money coming in is either test balance or the other half of a reversal, which its debit already shows.
        if (debit === 0 || at < from || at >= to) continue;
        const source = listed ?? transaction.parse(await this.call('GET', `/transactions/${id}`, signal)).source;
        if (!source) throw new Error('The statement has a line without details, so the day cannot be matched yet.');
        if (source.entity !== 'payout') continue;
        // `amount`, because the debit also includes Razorpay's fee.
        const sent = debitedPayout.parse(source);
        if (sent.status !== 'processed' && sent.status !== 'reversed')
          throw new Error('A payout from this day is still open, so the day cannot be matched yet.');
        // A payout made by hand on the dashboard has no payment of ours, and should show up as a difference.
        const line = { paymentId: sent.notes.payment ?? sent.id, amount: paise(sent.amount), reference: sent.id, at };
        records.push({ ...line, kind: 'PAID' });
        if (sent.status === 'reversed') records.push({ ...line, kind: 'RETURNED' });
      }
      if (items.length < PAGE) return records;
    }
  }

  private async find(paymentId: string, signal: AbortSignal) {
    const query = new URLSearchParams({ account_number: this.keys.accountNumber, reference_id: paymentId });
    const { items } = listOf(payout).parse(await this.call('GET', `/payouts?${query}`, signal));
    if (items.length > 1) throw new Error('More than one payout has this payment ID.');
    return items[0];
  }

  private reply({ id, amount, status, status_details }: z.infer<typeof payout>, expected = amount): GatewayReply {
    if (amount !== expected) throw new Error('The payout has a different amount.');
    const bankReference = id;
    switch (status) {
      case 'queued':
      case 'pending':
      case 'scheduled':
      case 'processing':
        return { status: 'PENDING', bankReference };
      case 'processed':
        return { status: 'SUCCESS', bankReference };
      case 'reversed':
        return { status: 'REVERSED', bankReference };
      case 'rejected':
        return { status: 'DECLINED', reason: 'DECLINED_BY_BANK', bankReference };
      case 'cancelled':
      case 'failed':
        return { status: 'FAILED', reason: reasonFor(status_details), bankReference };
      default:
        // A state we have never heard of is no reason to tell someone their money is safe, or gone.
        throw new Error('Unknown payout state.');
    }
  }

  private async call(
    method: 'GET' | 'POST',
    path: string,
    signal: AbortSignal,
    body?: object,
    headers: Record<string, string> = {},
  ): Promise<unknown> {
    const login = Buffer.from(`${this.keys.keyId}:${this.keys.keySecret}`).toString('base64');
    const response = await this.request(API + path, {
      method,
      signal,
      redirect: 'error',
      headers: {
        authorization: `Basic ${login}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 400 && method === 'POST') throw new Refused('Razorpay refused the request.');
    if (!response.ok) throw new Error(`Razorpay answered ${response.status}.`);
    return response.json();
  }
}

function reasonFor(details: z.infer<typeof payout>['status_details']): FailureReason {
  if (/low_balance|insufficient/.test(details?.reason ?? '')) return 'INSUFFICIENT_FUNDS';
  return details?.source === 'beneficiary_bank' ? 'PAYEE_BANK_UNAVAILABLE' : 'DECLINED_BY_BANK';
}

/** Razorpay signs the exact bytes of the body, without a timestamp. Repeats are caught by the event ID instead. */
export function verifyRazorpayWebhook(secret: string, signature: string | undefined, body: string): boolean {
  if (!signature) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(body).digest('hex'));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const event = z.object({ payload: z.object({ payout: z.object({ entity: z.object({ reference_id: z.uuid() }) }) }) });

/** Which payment an event is about, or null when it is not about one of ours. */
export function paymentInEvent(json: unknown): string | null {
  return event.safeParse(json).data?.payload.payout.entity.reference_id ?? null;
}
