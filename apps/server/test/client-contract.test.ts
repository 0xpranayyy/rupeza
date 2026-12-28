import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { paise, TEST_CODE } from '@rupeza/core';
import { JuspayUpiProvider, type TpapBridge } from '../../mobile/src/providers/juspay/JuspayUpiProvider';
import { PaymentsApi, type TokenVault } from '../../mobile/src/providers/juspay/PaymentsApi';
import { buildApp } from '../src/app';
import { openDb } from '../src/db';
import { SimulatedGateway } from '../src/gateway';

let time = Date.UTC(2026, 0, 15);
let app: ReturnType<typeof buildApp>['app'];
let api: PaymentsApi;
let tokens: Awaited<ReturnType<TokenVault['read']>>;
let url: string;

beforeEach(async () => {
  ({ app } = buildApp({
    db: openDb(':memory:'),
    gateway: new SimulatedGateway(),
    webhookSecret: 'x'.repeat(32),
    now: () => time,
  }));
  url = await app.listen({ port: 0, host: '127.0.0.1' });
  const post = async (path: string, body: object) =>
    (
      await fetch(url + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
    ).json() as Promise<Record<string, string>>;
  const { challengeId } = await post('/v1/auth/code', { phone: '5550000001' });
  const session = await post('/v1/auth/verify', { challengeId, code: TEST_CODE });
  tokens = { accessToken: session.accessToken!, refreshToken: session.refreshToken! };
  api = new PaymentsApi(url, {
    read: async () => tokens,
    write: async (next) => void (tokens = next),
    clear: async () => void (tokens = null),
  });
});
afterEach(() => app.close());

const request = { idempotencyKey: 'contract-key-1', payeeVpa: 'tara@rupezatest', amount: paise(2500), accountId: 'a1' };

it('creates, replays, authorizes and lists through the app’s own client', async () => {
  const created = await api.create(request);
  expect((await api.create(request)).id).toBe(created.id);
  expect((await api.authorize(created.id)).status).toBe('SUCCESS');
  expect((await api.list()).items).toHaveLength(1);
});

it('ends as paid when the PIN is entered in the bank’s screen, through the real adapter', async () => {
  const gateway = new SimulatedGateway();
  gateway.status = async () => ({ status: 'SUCCESS', bankReference: 'SIM-1' });
  const live = buildApp({ db: openDb(':memory:'), gateway, webhookSecret: 'x'.repeat(32), now: () => time });
  const at = await live.app.listen({ port: 0, host: '127.0.0.1' });
  const post = async (path: string, body: object) =>
    (
      await fetch(at + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
    ).json() as Promise<Record<string, string>>;
  const { challengeId } = await post('/v1/auth/code', { phone: '5550000001' });
  const session = await post('/v1/auth/verify', { challengeId, code: TEST_CODE });
  const signedIn = { accessToken: session.accessToken!, refreshToken: session.refreshToken! };
  const client = new PaymentsApi(at, { read: async () => signedIn, write: async () => {}, clear: async () => {} });
  const seen: string[] = [];
  const sdk = { collectAuthorization: async (payment: { status: string }) => void seen.push(payment.status) };
  const provider = new JuspayUpiProvider(sdk as unknown as TpapBridge, client, randomUUID);

  const { id } = await provider.initiatePayment(request);
  expect(await provider.authorizePayment(id)).toMatchObject({ status: 'SUCCESS', bankReference: 'SIM-1' });
  expect(seen).toEqual(['AWAITING_PIN']);
  // Ten minutes later the old code turned this into a failure.
  time += 11 * 60_000;
  await live.payments.reconcile();
  time -= 11 * 60_000;
  expect((await provider.getTransaction(id)).status).toBe('SUCCESS');
  await live.app.close();
});

it('reads limits and counts balance checks through the app’s own client', async () => {
  await api.authorize((await api.create(request)).id);
  expect(await api.allowance()).toMatchObject({ asOf: time, recent: [{ amount: 2500, at: time }] });
  for (let i = 0; i < 50; i++) await api.use('BALANCE_CHECK');
  await expect(api.use('BALANCE_CHECK')).rejects.toMatchObject({ code: 'BALANCE_CHECK_LIMIT' });
});

it('maps server errors to app errors', async () => {
  await expect(api.create({ ...request, payeeVpa: 'nobody@rupezatest' })).rejects.toMatchObject({
    code: 'VPA_NOT_FOUND',
  });
});

it('shares one token renewal between parallel requests', async () => {
  time += 16 * 60_000;
  const pages = await Promise.all([api.list(), api.list(), api.list()]);
  expect(pages).toHaveLength(3);
});

it('signs out when renewal is refused', async () => {
  time += 31 * 24 * 60 * 60_000;
  await expect(api.list()).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
  expect(tokens).toBeNull();
});

it('keeps the session when a late rejection arrives after renewal, and when renewal hits an outage', async () => {
  time += 16 * 60_000;
  const vault: TokenVault = {
    read: async () => tokens,
    write: async (next) => void (tokens = next),
    clear: async () => void (tokens = null),
  };
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let calls = 0;
  const slow = new PaymentsApi(url, vault, async (target, init) => {
    const response = await fetch(target, init);
    if (++calls === 1) await gate;
    return response;
  });
  const late = slow.list();
  await slow.list();
  release();
  expect((await late).items).toEqual([]);

  time += 16 * 60_000;
  const outage = new PaymentsApi(url, vault, async (target, init) =>
    target.endsWith('/auth/refresh') ? new Response('{}', { status: 503 }) : fetch(target, init),
  );
  await expect(outage.list()).rejects.toMatchObject({ code: 'UNKNOWN' });
  expect(tokens).not.toBeNull();
});
