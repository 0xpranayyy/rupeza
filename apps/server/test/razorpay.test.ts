import { createHmac, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { paise, TEST_CODE } from '@rupeza/core';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openDb } from '../src/db';
import { RazorpaySandboxGateway } from '../src/razorpay';

const KEYS = { keyId: 'rzp_test_abc123', keySecret: 'key-secret', accountNumber: '7878780080316316' };
const HOOK = 'razorpay-webhook-secret-for-these-tests';
const PAYEE = 'meghdoot.chai@rupezatest';
const DAY = 86_400_000;

interface Payout {
  id: string;
  amount: number;
  status: string;
  status_details: { source: string; reason: string } | null;
  reference_id: string;
  notes: object;
  at: number;
}

/** Razorpay as its documentation describes it, corrected where the real sandbox behaved differently. */
class FakeRazorpay {
  payouts = new Map<string, Payout>();
  calls: { method: string; path: string; headers: Record<string, string>; body?: Record<string, unknown> }[] = [];
  next: Partial<Payout> = {};
  /** Replaces the answer to a path, once, after or instead of doing the work. */
  trouble?: { path: string; status?: number; afterwards?: boolean };
  extra: object[] = [];

  constructor(private readonly now: () => number) {}

  fetch = (async (input: string, init: RequestInit) => {
    const url = new URL(input);
    const path = url.pathname.replace('/v1', '');
    const headers = init.headers as Record<string, string>;
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    this.calls.push({ method: init.method!, path, headers, body });
    const trouble = this.trouble?.path === path ? this.trouble : undefined;
    if (trouble) this.trouble = undefined;
    if (trouble && !trouble.afterwards) return this.fail(trouble.status);
    const answer = this.answer(init.method!, path, url.searchParams, headers, body);
    return trouble || !answer ? this.fail(trouble ? trouble.status : 400) : Response.json(answer);
  }) as unknown as typeof fetch;

  get only() {
    expect(this.payouts.size).toBe(1);
    return [...this.payouts.values()][0]!;
  }

  private fail(status?: number) {
    if (!status) throw new TypeError('fetch failed');
    return Response.json({ error: { code: 'BAD_REQUEST_ERROR' } }, { status });
  }

  private answer(
    method: string,
    path: string,
    query: URLSearchParams,
    headers: Record<string, string>,
    body: Record<string, unknown>,
  ) {
    if (path === '/contacts') return { id: 'cont_1' };
    if (path === '/fund_accounts') return { id: 'fa_1' };
    if (path === '/payouts' && method === 'POST') {
      const key = headers['X-Payout-Idempotency']!;
      const known = this.payouts.get(key);
      if (known && known.amount !== body.amount) return null;
      const made = known ?? {
        id: `pout_${this.payouts.size + 1}`,
        amount: body.amount as number,
        status: 'processing',
        status_details: null,
        reference_id: body.reference_id as string,
        notes: body.notes as object,
        at: this.now(),
        ...this.next,
      };
      this.payouts.set(key, made);
      return made;
    }
    if (path === '/payouts')
      return { items: [...this.payouts.values()].filter((made) => made.reference_id === query.get('reference_id')) };
    // As the real sandbox does: the fee is in the debit, and only a line fetched by itself has its source.
    const lines = [...this.payouts.values()].map((made) => ({
      id: made.id.replace('pout', 'txn'),
      debit: made.amount + 236,
      credit: 0,
      created_at: Math.floor(made.at / 1000),
      source: null,
    }));
    if (path.startsWith('/transactions/')) {
      const line = lines.find(({ id }) => path.endsWith(id))!;
      const made = [...this.payouts.values()].find(({ id }) => id === line.id.replace('txn', 'pout'))!;
      const { id, amount, status, notes } = made;
      return { ...line, created_at: String(line.created_at), source: { entity: 'payout', id, amount, status, notes } };
    }
    const skip = Number(query.get('skip'));
    return { items: [...lines, ...this.extra].slice(skip, skip + Number(query.get('count'))) };
  }
}

describe('Razorpay sandbox', () => {
  let time: number;
  let razorpay: FakeRazorpay;
  let gateway: RazorpaySandboxGateway;
  let built: ReturnType<typeof buildApp>;
  let access: string;

  const post = async (url: string, payload?: object, headers: Record<string, string> = {}) =>
    (
      await built.app.inject({
        method: 'POST',
        url,
        payload,
        headers: { ...(access ? { authorization: `Bearer ${access}` } : {}), ...headers },
      })
    ).json();
  const pay = async (amount = 250_00) => {
    const made = await post(
      '/v1/payments',
      { payeeVpa: PAYEE, amount, accountId: 'acc-saffron-4821', allowDuplicate: true },
      { 'idempotency-key': randomUUID() },
    );
    return post(`/v1/payments/${made.id}/authorize`);
  };
  const hook = (body: string, options: { secret?: string; id?: string } = {}) =>
    built.app.inject({
      method: 'POST',
      url: '/v1/webhooks/razorpay',
      payload: body,
      headers: {
        'content-type': 'application/json',
        'x-razorpay-event-id': options.id ?? randomUUID(),
        'x-razorpay-signature': createHmac('sha256', options.secret ?? HOOK)
          .update(body)
          .digest('hex'),
      },
    });
  const about = (id: string, status: string) =>
    JSON.stringify({
      event: `payout.${status}`,
      payload: { payout: { entity: { id: 'pout_1', reference_id: id, status } } },
    });
  /** Moves the payout on the dashboard, which makes Razorpay send its event. */
  const move = async (id: string, status: string) => {
    razorpay.only.status = status;
    await hook(about(id, status));
    return built.payments.find(id)!.status;
  };

  beforeEach(async () => {
    time = Date.UTC(2027, 0, 2, 6);
    access = '';
    razorpay = new FakeRazorpay(() => time);
    gateway = new RazorpaySandboxGateway(KEYS, razorpay.fetch);
    built = buildApp({
      db: openDb(':memory:'),
      gateway,
      webhookSecret: 'x'.repeat(32),
      razorpayWebhookSecret: HOOK,
      mode: 'sandbox',
      now: () => time,
      requestsPerMinute: 10_000,
    });
    const { challengeId } = await post('/v1/auth/code', { phone: '5550000001' });
    access = (await post('/v1/auth/verify', { challengeId, code: TEST_CODE })).accessToken;
  });

  it('sends one payout with our payment ID, and stays pending until Razorpay says more', async () => {
    const payment = await pay();
    expect(payment).toMatchObject({ status: 'PENDING', simulated: true });
    const sent = razorpay.calls.at(-1)!;
    expect(sent.headers['X-Payout-Idempotency']).toBe(payment.id);
    expect(sent.headers.authorization).toBe(`Basic ${btoa('rzp_test_abc123:key-secret')}`);
    expect(sent.body).toMatchObject({
      account_number: KEYS.accountNumber,
      amount: 250_00,
      currency: 'INR',
      mode: 'UPI',
      reference_id: payment.id,
    });
    expect(built.ledger.taken(payment.id)).toBe(0);
  });

  it('follows a payment that is paid and later comes back', async () => {
    const { id } = await pay();
    expect(await move(id, 'processed')).toBe('SUCCESS');
    expect(built.ledger.taken(id)).toBe(250_00);
    expect(await move(id, 'reversed')).toBe('REVERSED');
    expect(built.ledger.taken(id)).toBe(0);
  });

  it.each([
    ['queued', null, 'PENDING', undefined],
    ['reversed', null, 'REVERSED', undefined],
    ['rejected', null, 'DECLINED', 'DECLINED_BY_BANK'],
    ['cancelled', null, 'FAILED', 'DECLINED_BY_BANK'],
    ['failed', { source: 'business', reason: 'low_balance' }, 'FAILED', 'INSUFFICIENT_FUNDS'],
    ['failed', { source: 'beneficiary_bank', reason: 'bank_down' }, 'FAILED', 'PAYEE_BANK_UNAVAILABLE'],
    ['something_new', null, 'PENDING', undefined],
  ])('reads %s (%o) as %s', async (status, status_details, expected, reason) => {
    razorpay.next = { status, status_details };
    const payment = await pay();
    expect([payment.status, payment.reason]).toEqual([expected, reason]);
  });

  it('keeps a payment open when the answer is lost, and never sends it again', async () => {
    razorpay.trouble = { path: '/payouts', afterwards: true };
    const { id, status } = await pay();
    expect(status).toBe('PENDING');
    await post(`/v1/payments/${id}/authorize`);
    expect(razorpay.payouts.size).toBe(1);
    expect(await move(id, 'processed')).toBe('SUCCESS');
  });

  it('calls it failed only when Razorpay refused it', async () => {
    razorpay.trouble = { path: '/fund_accounts', status: 400 };
    expect((await pay()).status).toBe('FAILED');
    expect(razorpay.payouts.size).toBe(0);
    for (const status of [401, 429, 500]) {
      razorpay.trouble = { path: '/payouts', status };
      expect((await pay()).status).toBe('PENDING');
    }
  });

  it('never calls a payment failed because its ID was already used', async () => {
    const { id } = await pay();
    const again = await gateway.submit({ id, payeeVpa: PAYEE, amount: paise(40_00) }, AbortSignal.timeout(1_000));
    expect(again.status).toBe('PENDING');
    expect(razorpay.payouts.size).toBe(1);
  });

  it('asks Razorpay instead of believing an event', async () => {
    const { id } = await pay();
    expect((await hook(about(id, 'processed'))).json()).toEqual({ result: 'processed' });
    expect(built.payments.find(id)!.status).toBe('PENDING');
  });

  it('keeps asking without an event, while someone moves the payout by hand', async () => {
    const { id } = await pay();
    for (let n = 0; n < 10; n++) {
      time += 15_000;
      await built.payments.reconcile();
    }
    razorpay.only.status = 'processed';
    time += 4_000;
    expect((await post(`/v1/payments/${id}/refresh`)).status).toBe('SUCCESS');
  });

  it('refuses forged events, handles repeats once and accepts events about other things', async () => {
    const { id } = await pay();
    razorpay.only.status = 'processed';
    expect((await hook(about(id, 'processed'), { secret: 'y'.repeat(32) })).statusCode).toBe(401);
    expect(built.payments.find(id)!.status).toBe('PENDING');
    expect((await hook(about(id, 'processed'), { id: 'evt_1' })).json()).toEqual({ result: 'processed' });
    expect((await hook(about(id, 'processed'), { id: 'evt_1' })).json()).toEqual({ result: 'duplicate' });
    expect((await hook(JSON.stringify({ event: 'transaction.created', payload: {} }))).json()).toEqual({
      result: 'ignored',
    });
  });

  it('matches the day with the account statement', async () => {
    const { id } = await pay();
    await move(id, 'processed');
    razorpay.extra = [
      { id: 'txn_in', debit: 0, credit: 5, created_at: time / 1000, source: { entity: 'bank_transfer' } },
    ];
    time += 2 * DAY;
    expect((await built.matching.catchUp())[0]).toMatchObject({ result: 'matched', bankRecords: 1 });
  });

  it('waits with the day while a payout is open, then matches it', async () => {
    const { id } = await pay();
    time += 2 * DAY;
    expect((await built.matching.catchUp())[0]!.result).toBe('failed');
    await move(id, 'reversed');
    time += DAY;
    expect((await built.matching.catchUp())[0]).toMatchObject({ result: 'matched', bankRecords: 2 });
  });

  it('does not match a day when a line of the statement has no details', async () => {
    const { id } = await pay();
    await move(id, 'processed');
    razorpay.trouble = { path: '/transactions/txn_1', status: 500 };
    time += 2 * DAY;
    expect((await built.matching.catchUp())[0]!.result).toBe('failed');
    time += DAY;
    expect((await built.matching.catchUp())[0]).toMatchObject({ result: 'matched', bankRecords: 1 });
  });

  it('reads every page of the statement, and shows payouts nobody made in Rupeza', async () => {
    const line = (n: number) => ({
      id: `txn_x${n}`,
      debit: 100,
      created_at: time / 1000,
      source: { entity: 'payout', id: `pout_x${n}`, amount: 100, status: 'processed', notes: [] },
    });
    razorpay.extra = Array.from({ length: 150 }, (_, n) => line(n));
    const records = await gateway.records(time, time + DAY, AbortSignal.timeout(1_000));
    expect(records).toHaveLength(150);
    expect(records[149]).toMatchObject({ paymentId: 'pout_x149', amount: paise(100) });
  });

  it('accepts nothing but test keys', () => {
    const env = {
      RUPEZA_MODE: 'sandbox',
      WEBHOOK_SECRET: 'x'.repeat(32),
      RAZORPAY_KEY_ID: KEYS.keyId,
      RAZORPAY_KEY_SECRET: 'key-secret',
      RAZORPAY_ACCOUNT_NUMBER: KEYS.accountNumber,
      RAZORPAY_WEBHOOK_SECRET: '',
    };
    expect(loadConfig(env).razorpay).toMatchObject({ keyId: KEYS.keyId, webhookSecret: undefined });
    expect(() => loadConfig({ ...env, RAZORPAY_KEY_ID: 'rzp_live_abc123' })).toThrow('test key');
    expect(() => loadConfig({ ...env, RUPEZA_MODE: 'live' })).toThrow('refused');
    expect(() => new RazorpaySandboxGateway({ ...KEYS, keyId: 'rzp_live_abc123' })).toThrow('test keys');
  });
});
