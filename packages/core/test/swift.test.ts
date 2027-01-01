/**
 * The native iPhone app has its own copy of these rules in Swift. This writes down what they answer here, and
 * the Swift tests must answer the same. After a deliberate change: `npm test -w @rupeza/core -- -u`.
 */
import { expect, test } from 'vitest';
import { hi } from '../../../apps/mobile/src/i18n/hi';
import { hiSamples } from '../../../apps/mobile/src/i18n/hi-samples';
import { NOTES } from '../../../apps/mobile/src/theme/notes';
import {
  canTransition,
  formatPaise,
  isValidVpa,
  MockUpiProvider,
  paise,
  parseRupees,
  parseUpiQr,
  speakPaise,
  spellPaise,
  TEST_BANKS,
  TEST_IDENTITIES,
  TEST_PAYEES,
  TEST_QRS,
  toUpiAmount,
  type PaymentStatus,
  type UpiError,
} from '../src';
import { SEED_HISTORY } from '../src/simulation/fixtures';

const SWIFT = '../../../apps/ios/RupezaCore';
const json = (value: unknown) => `${JSON.stringify(value, null, 1)}\n`;

const AMOUNTS = [
  0, 1, 50, 99, 100, 101, 1000, 1999, 2000, 4999, 5000, 9999, 10000, 19999, 20000, 49999, 50000, 99900, 100000, 123456,
  199999, 200000, 1250050, 9999999, 10000000, 12345650, 999999999, 1234567890,
];
const TYPED = '|0|1|12.|12.5|12.50|12.505|.5|1,000|-5|+5|1e3| 7 |٣|1234567890|999999999|00012|1.2.3|०'.split('|');
const ADDRESSES =
  'a@b|ab@b1|Tara@rupezatest| tara@rupezatest |a b@bank|tara@1bank|.ab@bank|tara|tara@@b|tara@bank.x'.split('|');
const CODES = [
  ...TEST_QRS.map((qr) => qr.data),
  '',
  '   ',
  'upi://pay',
  'upi://pay?',
  'UPI://PAY?pa=tara@rupezatest',
  'upi://pay/?pa=tara@rupezatest&am=0',
  'upi://pay?pa=Tara@RupezaTest&pn=Tara+K&am=12.5&tn=two%20words',
  'upi://pay?pn=Nobody',
  'upi://pay?pa=&pn=Nobody',
  'upi://pay?pa=nope',
  'upi://pay?pa=tara@rupezatest&PA=noor@rupezatest',
  'upi://pay?pa=tara@rupezatest&cu=USD',
  'upi://pay?pa=tara@rupezatest&cu=inr',
  'upi://pay?pa=tara@rupezatest&am=100000.01',
  'upi://pay?pa=tara@rupezatest&am=-5',
  'upi://pay?pa=tara@rupezatest&pn=%E0%A4',
  'upi://pay?pa=tara@rupezatest&pn=%E2%80%AEevil%00',
  'upi://pay?pa=tara@rupezatest&&tn=a=b',
  `upi://pay?pa=tara@rupezatest&tn=${'x'.repeat(100)}`,
  `upi://pay?pa=tara@rupezatest&tn=${'x'.repeat(2100)}`,
  'upi://mandate?pa=tara@rupezatest',
];
const STATUSES: PaymentStatus[] = ['CREATED', 'AWAITING_PIN', 'PENDING', 'SUCCESS', 'FAILED', 'DECLINED', 'REVERSED'];

async function journeys() {
  return Promise.all(
    [...TEST_PAYEES, { vpa: 'nobody@rupezatest' }, { vpa: 'aarohi@rupezatest' }, { vpa: 'someone@realbank' }].map(
      async ({ vpa }) => {
        const provider = new MockUpiProvider({ now: () => 1_800_000_000_000, sleep: async () => undefined });
        const { challengeId } = await provider.requestCode('5550000001');
        await provider.verifyCode(challengeId, '246810');
        await provider.bindDevice(() => undefined);
        const [account] = await provider.discoverAccounts('saffron');
        await provider.linkAccount(account!);
        const answers: string[] = [];
        let id = '';
        const ask = async (step: () => Promise<{ id: string; status: string }>) => {
          try {
            const payment = await step();
            id = payment.id;
            answers.push(payment.status);
          } catch (error) {
            answers.push((error as UpiError).code);
          }
        };
        await ask(() =>
          provider.initiatePayment({
            idempotencyKey: 'one',
            payeeVpa: vpa,
            amount: paise(12_345),
            accountId: account!.id,
          }),
        );
        if (id) await ask(() => provider.authorizePayment(id));
        for (let check = 0; id && check < 4; check++) await ask(() => provider.refreshPayment(id));
        const { available } = await provider.checkBalance(account!.id);
        return { payee: vpa, answers, balance: available };
      },
    ),
  );
}

test('what the Swift app must answer', async () => {
  const vectors = {
    amounts: AMOUNTS.map((value) => ({
      value,
      formatted: formatPaise(paise(value)),
      upi: toUpiAmount(paise(value)),
      spoken: speakPaise(paise(value)),
      spokenHindi: speakPaise(paise(value), 'hi'),
      spelled: spellPaise(paise(value)),
      spelledHindi: spellPaise(paise(value), 'hi'),
    })),
    typed: TYPED.map((text) => ({ text, value: parseRupees(text) })),
    addresses: ADDRESSES.map((text) => ({ text, valid: isValidVpa(text) })),
    codes: CODES.map((data) => {
      const read = parseUpiQr(data);
      if (!read.ok) return { data, error: read.error };
      const { payeeVpa, claimedName, amount, note } = read.value;
      return { data, payee: payeeVpa, name: claimedName, amount, note };
    }),
    moves: STATUSES.flatMap((from) => STATUSES.filter((to) => canTransition(from, to)).map((to) => `${from}>${to}`)),
    notes: NOTES,
    banks: TEST_BANKS.map((bank) => `${bank.id} ${bank.name}`),
    people: TEST_IDENTITIES.map(
      (person) =>
        `${person.phone} ${person.name}, ${person.about}: ` +
        person.accounts.map((entry) => `${entry.id} ${entry.type} ${entry.opening}`).join(', '),
    ),
    payees: TEST_PAYEES.map((payee) => `${payee.vpa} ${payee.name}, ${payee.category ?? '-'}: ${payee.outcome}`),
    testCodes: TEST_QRS.map((qr) => `${qr.title}: ${qr.outcome} ${qr.data}`),
    history: SEED_HISTORY.map(
      ([, local, rupees, direction, status, note]) =>
        `${local}@rupezatest ${rupees * 100} ${direction} ${status} ${note ?? '-'}`,
    ),
    journeys: await journeys(),
  };
  await expect(json(vectors)).toMatchFileSnapshot(`${SWIFT}/Tests/RupezaCoreTests/vectors.json`);
});

test('the Hindi the Swift app reads', async () => {
  await expect(json({ ...hi, ...hiSamples })).toMatchFileSnapshot(`${SWIFT}/Sources/RupezaCore/hi.json`);
});
