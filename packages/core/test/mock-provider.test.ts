import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryStore, MockUpiProvider, TEST_CODE, paise, type BindingStep, type PaymentRequest } from '../src';
import { SEED_HISTORY } from '../src/simulation/fixtures';

const SAFFRON = 'acc-saffron-4821';
const OPENING = 48_250_00;

async function signIn(provider: MockUpiProvider, phone = '5550000001') {
  const { challengeId } = await provider.requestCode(phone);
  await provider.verifyCode(challengeId, TEST_CODE);
}

describe('MockUpiProvider', () => {
  let time: number;
  let store: MemoryStore;
  let provider: MockUpiProvider;
  let keys = 0;
  const make = () => new MockUpiProvider({ store, now: () => time, sleep: async () => undefined });
  const request = (payee: string, rupees: number, extra: Partial<PaymentRequest> = {}): PaymentRequest => ({
    idempotencyKey: `key-${++keys}`,
    payeeVpa: `${payee}@rupezatest`,
    amount: paise(rupees * 100),
    accountId: SAFFRON,
    ...extra,
  });
  const pay = async (payee: string, rupees: number) =>
    provider.authorizePayment((await provider.initiatePayment(request(payee, rupees))).id);
  const balance = async () => (await provider.checkBalance(SAFFRON)).available;

  beforeEach(async () => {
    time = Date.UTC(2026, 0, 15, 6);
    store = new MemoryStore();
    provider = make();
    await signIn(provider);
    await provider.bindDevice(() => undefined);
    for (const account of await provider.discoverAccounts('saffron')) await provider.linkAccount(account);
  });

  it('succeeds, debits once and labels the reference as simulated', async () => {
    const payment = await pay('meghdoot.chai', 30);
    expect(payment).toMatchObject({
      status: 'SUCCESS',
      simulated: true,
      bankReference: expect.stringMatching(/^SIM\d{9}$/),
    });
    expect(await balance()).toBe(OPENING - 3000);
    await provider.authorizePayment(payment.id);
    expect(await balance()).toBe(OPENING - 3000);
  });

  it('holds a pending payment until the bank answers', async () => {
    const payment = await pay('monsoon.books', 499);
    expect(payment.status).toBe('PENDING');
    const seen = [];
    for (let i = 0; i < 3; i++) seen.push((await provider.refreshPayment(payment.id)).status);
    expect(seen).toEqual(['PENDING', 'PENDING', 'SUCCESS']);
    expect(await balance()).toBe(OPENING - 49900);
  });

  it.each([
    ['copper.kettle', 'FAILED', 'PAYEE_BANK_UNAVAILABLE'],
    ['paper.lantern', 'DECLINED', 'DECLINED_BY_BANK'],
  ])('%s ends as %s with no debit', async (payee, status, reason) => {
    expect(await pay(payee, 100)).toMatchObject({ status, reason });
    expect(await balance()).toBe(OPENING);
  });

  it('leaves a timed-out payment pending, never failed or successful, until checked', async () => {
    const created = await provider.initiatePayment(request('hilltop.fuel', 500));
    await expect(provider.authorizePayment(created.id)).rejects.toMatchObject({
      code: 'NETWORK_TIMEOUT',
      retryable: true,
    });
    expect((await provider.getTransaction(created.id)).status).toBe('PENDING');
    let last = created;
    for (let i = 0; i < 3; i++) last = await provider.refreshPayment(created.id);
    expect(last).toMatchObject({ status: 'FAILED', reason: 'NETWORK_TIMEOUT' });
    expect(await balance()).toBe(OPENING);
  });

  it('returns the money on a reversal, exactly once', async () => {
    const payment = await pay('bluebird.cabs', 340);
    expect(await balance()).toBe(OPENING - 34000);
    for (let i = 0; i < 6; i++) await provider.refreshPayment(payment.id);
    expect((await provider.getTransaction(payment.id)).status).toBe('REVERSED');
    expect(await balance()).toBe(OPENING);
  });

  it('fails when the account is short', async () => {
    expect(await pay('ishaan', 90_000)).toMatchObject({ status: 'FAILED', reason: 'INSUFFICIENT_FUNDS' });
  });

  it('replays an idempotency key and rejects its reuse for another payment', async () => {
    const original = request('tara', 100);
    const first = await provider.initiatePayment(original);
    expect((await provider.initiatePayment(original)).id).toBe(first.id);
    await expect(provider.initiatePayment({ ...original, amount: paise(200_00) })).rejects.toMatchObject({
      code: 'IDEMPOTENCY_CONFLICT',
    });
  });

  it('questions a likely duplicate, then allows it when confirmed or later', async () => {
    await pay('tara', 100);
    await expect(provider.initiatePayment(request('tara', 100))).rejects.toMatchObject({ code: 'DUPLICATE_SUSPECTED' });
    await expect(provider.initiatePayment(request('tara', 100, { allowDuplicate: true }))).resolves.toBeDefined();
    time += 3 * 60_000;
    await expect(provider.initiatePayment(request('tara', 100))).resolves.toBeDefined();
  });

  it('refuses addresses outside the test directory, its own, and bad amounts', async () => {
    await expect(provider.resolvePayee('someone@examplebank')).rejects.toMatchObject({ code: 'VPA_NOT_SIMULATED' });
    await expect(provider.resolvePayee('nobody@rupezatest')).rejects.toMatchObject({ code: 'VPA_NOT_FOUND' });
    await expect(provider.resolvePayee('aarohi@rupezatest')).rejects.toMatchObject({ code: 'SELF_PAYMENT' });
    await expect(provider.initiatePayment(request('tara', 0))).rejects.toMatchObject({ code: 'INVALID_AMOUNT' });
    await expect(provider.initiatePayment(request('tara', 1_00_001))).rejects.toMatchObject({ code: 'LIMIT_EXCEEDED' });
  });

  it('refuses everything while offline without changing the ledger', async () => {
    const created = await provider.initiatePayment(request('tara', 100));
    provider.offline = true;
    await expect(provider.authorizePayment(created.id)).rejects.toMatchObject({ code: 'OFFLINE' });
    provider.offline = false;
    expect(await balance()).toBe(OPENING);
  });

  it('searches, filters and pages history', async () => {
    expect((await provider.listTransactions({ search: 'badminton' })).items).toHaveLength(1);
    expect((await provider.listTransactions({ search: '₹5,000' })).items[0]?.counterparty.name).toBe('Devika Rao');
    expect((await provider.listTransactions({ filter: 'FAILED' })).items.map((item) => item.status)).toEqual([
      'FAILED',
      'REVERSED',
      'DECLINED',
    ]);
    const first = await provider.listTransactions({ limit: 10 });
    const second = await provider.listTransactions({ limit: 10, cursor: first.nextCursor });
    expect([first.items.length, second.items.length]).toEqual([10, 10]);
    const rest = await provider.listTransactions({ limit: 100, cursor: second.nextCursor });
    expect([rest.items.length, rest.nextCursor]).toEqual([SEED_HISTORY.length - 20, undefined]);
    const ids = [...first.items, ...second.items, ...rest.items].map((item) => item.id);
    expect(new Set(ids).size).toBe(SEED_HISTORY.length);
  });

  it('keeps abandoned intents out of history', async () => {
    await provider.initiatePayment(request('tara', 9317));
    expect((await provider.listTransactions({ search: '9317' })).items).toHaveLength(0);
  });

  it('survives a restart', async () => {
    const payment = await pay('meghdoot.chai', 30);
    const reopened = make();
    expect((await reopened.restore())?.name).toBe('Aarohi Mehta');
    expect((await reopened.getTransaction(payment.id)).status).toBe('SUCCESS');
  });

  it('limits code attempts and expires codes', async () => {
    const { challengeId } = await provider.requestCode('5550000001');
    for (let i = 0; i < 5; i++)
      await expect(provider.verifyCode(challengeId, '000000')).rejects.toMatchObject({ code: 'INVALID_CODE' });
    await expect(provider.verifyCode(challengeId, TEST_CODE)).rejects.toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
    const again = await provider.requestCode('5550000001');
    time += 6 * 60_000;
    await expect(provider.verifyCode(again.challengeId, TEST_CODE)).rejects.toMatchObject({ code: 'CODE_EXPIRED' });
  });

  it('fails binding once for the identity that should, then recovers', async () => {
    await signIn(provider, '5550000004');
    const steps: BindingStep[] = [];
    await expect(provider.bindDevice((step) => steps.push(step))).rejects.toMatchObject({ code: 'BINDING_FAILED' });
    await provider.bindDevice((step) => steps.push(step));
    expect(steps.at(-1)).toBe('BOUND');
  });

  it('protects the last account and the primary UPI ID', async () => {
    await provider.unlinkAccount(SAFFRON);
    expect((await provider.listAccounts())[0]?.isDefault).toBe(true);
    await expect(provider.unlinkAccount('acc-saffron-7710')).rejects.toMatchObject({ code: 'LAST_ACCOUNT' });
    await expect(provider.removeVpa('aarohi@rupezatest')).rejects.toMatchObject({ code: 'PRIMARY_VPA' });
    await expect(provider.createVpa('tara')).rejects.toMatchObject({ code: 'VPA_TAKEN' });
    await provider.createVpa('aarohi.shop');
    await provider.setPrimaryVpa('aarohi.shop@rupezatest');
    await provider.removeVpa('aarohi@rupezatest');
    expect(await provider.listVpas()).toEqual([{ address: 'aarohi.shop@rupezatest', isPrimary: true }]);
  });
});
