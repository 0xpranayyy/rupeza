import { describe, expect, it } from 'vitest';
import {
  leftToSend,
  limitReached,
  MemoryStore,
  MockUpiProvider,
  paise,
  TEST_CODE,
  whenAllowed,
  type Allowance,
} from '../src';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 28, 12);
const allowance = (recent: [hoursAgo: number, rupees: number][], payments = 20): Allowance => ({
  asOf: NOW,
  amount: paise(1_00_000_00),
  payments,
  recent: recent.map(([ago, rupees]) => ({ at: NOW - ago * HOUR, amount: paise(rupees * 100) })),
});

describe('daily limits', () => {
  it('allows the exact amount left and not a paisa more', () => {
    const used = allowance([[2, 60_000]]);
    expect(leftToSend(used)).toBe(40_000_00);
    expect(limitReached(used, 40_000_00)).toBeNull();
    expect(limitReached(used, 40_000_01)).toBe('DAILY_LIMIT');
  });

  it('looks back 24 hours from now, not to midnight', () => {
    expect(leftToSend(allowance([[24, 90_000]]))).toBe(1_00_000_00);
    expect(leftToSend(allowance([[23.99, 90_000]]))).toBe(10_000_00);
  });

  it('finds the first moment an amount fits, as earlier payments drop out one by one', () => {
    const used = allowance([
      [20, 30_000],
      [10, 50_000],
      [1, 20_000],
    ]);
    expect(whenAllowed(used, 100)).toBe(NOW + 4 * HOUR);
    expect(whenAllowed(used, 30_000_01)).toBe(NOW + 14 * HOUR);
    expect(whenAllowed(used, 1_00_000_00)).toBe(NOW + 23 * HOUR);
    expect(whenAllowed(used, 1_00_000_01)).toBeNull();
    expect(whenAllowed(allowance([]), 100)).toBe(NOW);
  });

  it('counts payments as well as money', () => {
    const used = allowance(
      [
        [5, 1],
        [3, 1],
      ],
      2,
    );
    expect(limitReached(used, 100)).toBe('DAILY_COUNT');
    expect(whenAllowed(used, 100)).toBe(NOW + 19 * HOUR);
  });
});

describe('limits in the simulator', () => {
  let time = NOW;
  let key = 0;
  const signedIn = async (phone = '5550000001') => {
    time = NOW;
    const provider = new MockUpiProvider({ store: new MemoryStore(), now: () => time, sleep: async () => undefined });
    const { challengeId } = await provider.requestCode(phone);
    await provider.verifyCode(challengeId, TEST_CODE);
    await provider.bindDevice(() => undefined);
    for (const account of await provider.discoverAccounts('saffron')) await provider.linkAccount(account);
    time += 30 * HOUR; // Past the sample history.
    return provider;
  };
  const make = (provider: MockUpiProvider, payeeVpa: string, rupees: number) =>
    provider.initiatePayment({
      idempotencyKey: `limit-${++key}`,
      payeeVpa: `${payeeVpa}@rupezatest`,
      amount: paise(rupees * 100),
      accountId: 'acc-saffron-4821',
      allowDuplicate: true,
    });

  it('stops the 21st payment and lets it through a day after the first', async () => {
    const provider = await signedIn();
    for (let i = 0; i < 20; i++) await provider.authorizePayment((await make(provider, 'tara', 1)).id);
    await expect(make(provider, 'tara', 1)).rejects.toMatchObject({ code: 'DAILY_COUNT' });
    time += 24 * HOUR;
    await expect(make(provider, 'tara', 1)).resolves.toBeDefined();
  });

  it('checks again at approval, and gives the room of a failed payment back', async () => {
    const provider = await signedIn();
    const first = await make(provider, 'copper.kettle', 40_000);
    const second = await make(provider, 'tara', 40_000);
    const third = await make(provider, 'noor', 70_000);
    expect((await provider.authorizePayment(first.id)).status).toBe('FAILED');
    expect((await provider.authorizePayment(second.id)).status).toBe('SUCCESS');
    await expect(provider.authorizePayment(third.id)).rejects.toMatchObject({ code: 'DAILY_LIMIT' });
    expect((await provider.getTransaction(third.id)).status).toBe('CREATED');
  });

  it('allows 50 balance checks in 24 hours', async () => {
    const provider = await signedIn();
    for (let i = 0; i < 50; i++) await provider.checkBalance('acc-saffron-4821');
    await expect(provider.checkBalance('acc-saffron-4821')).rejects.toMatchObject({ code: 'BALANCE_CHECK_LIMIT' });
    time += 24 * HOUR;
    await expect(provider.checkBalance('acc-saffron-4821')).resolves.toBeDefined();
  });
});
