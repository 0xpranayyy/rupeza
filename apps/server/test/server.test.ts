import { beforeEach, describe, expect, it } from 'vitest';
import { TEST_CODE } from '@rupeza/core';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openDb } from '../src/db';
import { SimulatedGateway } from '../src/gateway';
import { signWebhook } from '../src/webhook';

const SECRET = 'test-secret-that-is-long-enough-for-hmac';
const MINUTE = 60_000;

describe('server', () => {
  let time: number;
  let gateway: SimulatedGateway;
  let built: ReturnType<typeof buildApp>;
  let access: string;
  let refresh: string;
  let keys = 0;

  const call = async (
    method: 'GET' | 'POST',
    url: string,
    body?: object,
    headers: Record<string, string> = {},
    token = access,
  ) => {
    const response = await built.app.inject({
      method,
      url,
      payload: body,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    });
    return {
      status: response.statusCode,
      body: response.body ? response.json() : undefined,
      headers: response.headers,
    };
  };
  const signIn = async (phone: string) => {
    const challenge = await call('POST', '/v1/auth/code', { phone }, {}, '');
    return (await call('POST', '/v1/auth/verify', { challengeId: challenge.body.challengeId, code: TEST_CODE }, {}, ''))
      .body;
  };
  const create = (payee: string, amount: number, key = `key-${++keys}-000000`, extra = {}) =>
    call(
      'POST',
      '/v1/payments',
      { payeeVpa: `${payee}@rupezatest`, amount, accountId: 'acc-saffron-4821', ...extra },
      { 'idempotency-key': key },
    );
  const pay = async (payee: string, amount: number) => {
    const created = await create(payee, amount);
    return (await call('POST', `/v1/payments/${created.body.id}/authorize`)).body;
  };
  const webhook = (event: object, options: { secret?: string; at?: number; tamper?: boolean } = {}) => {
    const body = JSON.stringify(event);
    const at = options.at ?? time;
    return built.app.inject({
      method: 'POST',
      url: '/v1/webhooks/psp',
      payload: options.tamper ? `${body} ` : body,
      headers: {
        'content-type': 'application/json',
        'x-rupeza-timestamp': String(at),
        'x-rupeza-signature': signWebhook(options.secret ?? SECRET, at, body),
      },
    });
  };

  beforeEach(async () => {
    time = Date.UTC(2026, 0, 15);
    gateway = new SimulatedGateway();
    built = buildApp({
      db: openDb(':memory:'),
      gateway,
      webhookSecret: SECRET,
      now: () => time,
      gatewayTimeout: 30,
      requestsPerMinute: 10_000,
    });
    ({ accessToken: access, refreshToken: refresh } = await signIn('5550000001'));
  });

  describe('sessions', () => {
    it('rejects missing, wrong and expired tokens', async () => {
      expect((await call('GET', '/v1/payments', undefined, {}, '')).status).toBe(401);
      expect((await call('GET', '/v1/payments', undefined, {}, 'x'.repeat(43))).status).toBe(401);
      time += 16 * MINUTE;
      expect((await call('GET', '/v1/payments')).status).toBe(401);
    });
    it('rotates refresh tokens and ends the session when an old one is reused', async () => {
      const next = (await call('POST', '/v1/auth/refresh', { refreshToken: refresh })).body;
      expect((await call('GET', '/v1/payments', undefined, {}, next.accessToken)).status).toBe(200);
      expect((await call('POST', '/v1/auth/refresh', { refreshToken: refresh })).status).toBe(401);
      expect((await call('GET', '/v1/payments', undefined, {}, next.accessToken)).status).toBe(401);
    });
    it('signs out', async () => {
      expect((await call('POST', '/v1/auth/sign-out')).status).toBe(204);
      expect((await call('GET', '/v1/payments')).status).toBe(401);
    });
    it('caps guesses, burns used codes and refuses real phone numbers', async () => {
      const { body } = await call('POST', '/v1/auth/code', { phone: '5550000002' });
      for (let i = 0; i < 5; i++)
        expect((await call('POST', '/v1/auth/verify', { challengeId: body.challengeId, code: '000000' })).status).toBe(
          401,
        );
      expect((await call('POST', '/v1/auth/verify', { challengeId: body.challengeId, code: TEST_CODE })).status).toBe(
        429,
      );
      expect((await call('POST', '/v1/auth/code', { phone: '9876543210' })).body.error.code).toBe('INVALID_PHONE');
    });
  });

  describe('payments', () => {
    it.each([
      ['meghdoot.chai', 'SUCCESS'],
      ['monsoon.books', 'PENDING'],
      ['copper.kettle', 'FAILED'],
      ['paper.lantern', 'DECLINED'],
    ])('%s answers %s', async (payee, status) => {
      expect(await pay(payee, 3000)).toMatchObject({ status, simulated: true });
    });
    it('needs an idempotency key, replays it, and refuses it for another payment', async () => {
      const body = { payeeVpa: 'tara@rupezatest', amount: 100, accountId: 'a' };
      expect((await call('POST', '/v1/payments', body)).body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
      const first = await create('tara', 5000, 'same-key-1');
      const second = await create('tara', 5000, 'same-key-1');
      expect([first.status, second.status, second.body.id]).toEqual([201, 200, first.body.id]);
      expect((await create('tara', 6000, 'same-key-1')).body.error.code).toBe('IDEMPOTENCY_CONFLICT');
    });
    it('creates one payment from parallel requests with one key', async () => {
      const results = await Promise.all(Array.from({ length: 8 }, () => create('tara', 5000, 'parallel-key')));
      expect(new Set(results.map((result) => result.body.id)).size).toBe(1);
    });
    it('submits once however many times approval is tapped', async () => {
      const { body } = await create('tara', 5000);
      await Promise.all(Array.from({ length: 6 }, () => call('POST', `/v1/payments/${body.id}/authorize`)));
      expect(gateway.submissions).toBe(1);
      expect((await call('GET', `/v1/payments/${body.id}`)).body.status).toBe('SUCCESS');
    });
    it('questions a duplicate unless it is confirmed', async () => {
      await pay('tara', 5000);
      expect((await create('tara', 5000)).body.error.code).toBe('DUPLICATE_SUSPECTED');
      expect((await create('tara', 5000, undefined, { allowDuplicate: true })).status).toBe(201);
    });
    it.each([
      [10.5, 400],
      [0, 400],
      [50, 422],
      [100_000_01, 422],
    ])('rejects an amount of %s paise', async (amount, status) => {
      expect((await create('tara', amount)).status).toBe(status);
    });
    it('rejects fields it does not know, such as a PIN', async () => {
      expect((await create('tara', 5000, undefined, { pin: '1234' })).status).toBe(400);
    });
    it('hides payments from other people', async () => {
      const { id } = await pay('tara', 5000);
      const other = await signIn('5550000002');
      expect((await call('GET', `/v1/payments/${id}`, undefined, {}, other.accessToken)).status).toBe(404);
    });
    it('reports insufficient funds', async () => {
      expect(await pay('tara', 60_000_00)).toMatchObject({ status: 'FAILED', reason: 'INSUFFICIENT_FUNDS' });
    });
    it('pages without gaps or repeats', async () => {
      for (let i = 1; i <= 5; i++) await pay('tara', i * 1000);
      const first = (await call('GET', '/v1/payments?limit=3')).body;
      const second = (await call('GET', `/v1/payments?limit=3&cursor=${first.nextCursor}`)).body;
      expect(new Set([...first.items, ...second.items].map((item: { id: string }) => item.id)).size).toBe(5);
      expect(second.nextCursor).toBeUndefined();
    });
  });

  describe('recovery', () => {
    it('keeps a timed-out submission pending and settles it by reconciling', async () => {
      const payment = await pay('hilltop.fuel', 50000);
      expect(payment.status).toBe('PENDING');
      for (let i = 0; i < 4; i++) {
        time += 60 * MINUTE;
        await built.payments.reconcile();
      }
      access = (await signIn('5550000001')).accessToken;
      expect((await call('GET', `/v1/payments/${payment.id}`)).body).toMatchObject({
        status: 'FAILED',
        reason: 'NETWORK_TIMEOUT',
      });
      expect(gateway.submissions).toBe(1);
    });
    it('does not turn a gateway outage into a failure', async () => {
      const payment = await pay('monsoon.books', 49900);
      gateway.status = async () => {
        throw new Error('down');
      };
      expect((await call('POST', `/v1/payments/${payment.id}/refresh`)).body.status).toBe('PENDING');
    });
    it('backs off, then flags a payment that never settles', async () => {
      await pay('nightowl.meds', 18000);
      expect((await built.payments.reconcile()).checked).toBe(0);
      for (let i = 0; i < 12; i++) {
        time += 61 * MINUTE;
        expect((await built.payments.reconcile()).checked).toBe(1);
      }
      const [row] = built.payments.list(await lookupUser(), 1).items;
      expect(row).toMatchObject({ status: 'PENDING', needs_attention: 1 });
    });
    it('expires intents nobody approved', async () => {
      const { body } = await create('tara', 5000);
      time += 11 * MINUTE;
      expect((await built.payments.reconcile()).expired).toBe(1);
      access = (await signIn('5550000001')).accessToken;
      expect((await call('POST', `/v1/payments/${body.id}/authorize`)).body).toMatchObject({
        status: 'FAILED',
        reason: 'EXPIRED',
      });
      expect(gateway.submissions).toBe(0);
    });
    const lookupUser = async () => {
      access = (await signIn('5550000001')).accessToken;
      const row = (await call('GET', '/v1/payments?limit=1')).body.items[0];
      return (built.payments as unknown as { row(id: string): { user_id: string } }).row(row.id).user_id;
    };
  });

  describe('webhooks', () => {
    it('refuses a bad secret, a changed body and an old timestamp', async () => {
      const { id } = await pay('monsoon.books', 49900);
      const event = { eventId: 'e1', paymentId: id };
      expect((await webhook(event, { secret: 'wrong' })).statusCode).toBe(401);
      expect((await webhook(event, { tamper: true })).statusCode).toBe(401);
      expect((await webhook(event, { at: time - 6 * MINUTE })).statusCode).toBe(401);
    });
    it('asks the gateway instead of believing the event, and handles each event once', async () => {
      const { id } = await pay('monsoon.books', 49900);
      const event = { eventId: 'e1', paymentId: id, status: 'SUCCESS' };
      expect((await webhook(event)).json()).toEqual({ result: 'processed' });
      expect((await call('GET', `/v1/payments/${id}`)).body.status).toBe('PENDING');
      expect((await webhook(event)).json()).toEqual({ result: 'duplicate' });
    });
    it('lets the sender retry when the gateway is down', async () => {
      const { id } = await pay('monsoon.books', 49900);
      const status = gateway.status.bind(gateway);
      gateway.status = async () => {
        throw new Error('down');
      };
      expect((await webhook({ eventId: 'e2', paymentId: id })).statusCode).toBe(503);
      gateway.status = status;
      expect((await webhook({ eventId: 'e2', paymentId: id })).json()).toEqual({ result: 'processed' });
    });
    it('records a reversal after success', async () => {
      const { id } = await pay('tara', 5000);
      gateway.status = async () => ({ status: 'REVERSED' });
      await webhook({ eventId: 'e3', paymentId: id });
      const { body } = await call('GET', `/v1/payments/${id}`);
      expect(body.timeline.map((event: { status: string }) => event.status)).toEqual([
        'CREATED',
        'PENDING',
        'SUCCESS',
        'REVERSED',
      ]);
    });
  });

  it('refuses to start in live mode or with a weak secret', () => {
    expect(() => loadConfig({ RUPEZA_MODE: 'live', WEBHOOK_SECRET: SECRET })).toThrow(/refused/);
    expect(() => loadConfig({ WEBHOOK_SECRET: 'short' })).toThrow();
  });
});
