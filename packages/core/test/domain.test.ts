import { describe, expect, it } from 'vitest';
import {
  buildUpiQr,
  canTransition,
  formatPaise,
  groupIndian,
  isTestVpa,
  isValidVpa,
  paise,
  parseRupees,
  parseUpiQr,
  speakPaise,
  spellPaise,
  TEST_IDENTITIES,
  TEST_PAYEES,
  TEST_QRS,
  toUpiAmount,
  transition,
  type Payment,
  type PaymentStatus,
} from '../src';

describe('money', () => {
  it.each([
    ['1', 100],
    ['1.5', 150],
    ['0.05', 5],
    ['1250.50', 125050],
    ['19.99', 1999],
    ['100000', 10000000],
  ])('parses %s', (input, expected) => {
    expect(parseRupees(input)).toBe(expected);
  });
  it.each(['', '.', '1.', '1.234', '-5', '+5', '1e3', '1,000', '٣', 'abc', '9999999999'])('rejects %j', (input) => {
    expect(parseRupees(input)).toBeNull();
  });
  it('refuses fractional paise', () => {
    expect(() => paise(10.5)).toThrow(RangeError);
    expect(() => paise(Number.NaN)).toThrow(RangeError);
  });
  it('groups the Indian way', () => {
    expect(['999', '1000', '100000', '12345678'].map(groupIndian)).toEqual(['999', '1,000', '1,00,000', '1,23,45,678']);
  });
  it('says amounts in Hindi, which has its own word for every number below a hundred', () => {
    const say = (value: number) => spellPaise(paise(value), 'hi');
    expect([1_00, 21_00, 1_250_50, 10_000_00, 1_00_000_00, 48_25_019_01].map(say)).toEqual([
      'एक रुपया',
      'इक्कीस रुपये',
      'एक हज़ार दो सौ पचास रुपये पचास पैसे',
      'दस हज़ार रुपये',
      'एक लाख रुपये',
      'अड़तालीस लाख पच्चीस हज़ार उन्नीस रुपये एक पैसा',
    ]);
    const words = Array.from({ length: 100 }, (_, value) => say(value * 100));
    expect(new Set(words).size).toBe(100);
    expect(words[99]).toBe('निन्यानवे रुपये');
    expect(speakPaise(paise(125050), 'hi')).toBe('1,250 रुपये 50 पैसे');
  });

  it('formats, speaks and serialises', () => {
    expect(formatPaise(paise(125050))).toBe('₹1,250.50');
    expect(formatPaise(paise(125000))).toBe('₹1,250');
    expect(formatPaise(paise(-500))).toBe('−₹5');
    expect(formatPaise(paise(5), { decimals: 'always' })).toBe('₹0.05');
    expect(speakPaise(paise(125050))).toBe('1,250 rupees and 50 paise');
    const spelled = [1_00, 21_00, 1_250_50, 10_000_00, 1_00_000_00, 48_25_019_00].map((n) => spellPaise(paise(n)));
    expect(spelled).toEqual([
      'One rupee',
      'Twenty-one rupees',
      'One thousand two hundred fifty rupees fifty paise',
      'Ten thousand rupees',
      'One lakh rupees',
      'Forty-eight lakh twenty-five thousand nineteen rupees',
    ]);
    expect(toUpiAmount(paise(3000))).toBe('30.00');
  });
});

describe('UPI addresses', () => {
  it('accepts well-formed addresses only', () => {
    expect(isValidVpa(' Tara@RupezaTest ')).toBe(true);
    for (const bad of ['tara', '@bank', 'tara@', 'ta ra@bank', 'a@b@c', 'tara@1bank', 'tara@bank.com'])
      expect(isValidVpa(bad)).toBe(false);
  });
  it('separates test addresses from everything else', () => {
    expect(isTestVpa('tara@rupezatest')).toBe(true);
    expect(isTestVpa('tara@rupezatest2')).toBe(false);
    expect(TEST_PAYEES.every((payee) => isTestVpa(payee.vpa))).toBe(true);
  });
  it('uses phone numbers nobody can own', () => {
    expect(TEST_IDENTITIES.every((identity) => /^[0-5]\d{9}$/.test(identity.phone))).toBe(true);
  });
});

describe('QR codes', () => {
  const error = (raw: string) => {
    const result = parseUpiQr(raw);
    return result.ok ? null : result.error;
  };
  it('round-trips a generated code', () => {
    const data = buildUpiQr({ payeeVpa: 'tara@rupezatest', name: 'Tara & Co', amount: paise(12345), note: '50% off?' });
    expect(parseUpiQr(data)).toEqual({
      ok: true,
      value: expect.objectContaining({
        payeeVpa: 'tara@rupezatest',
        claimedName: 'Tara & Co',
        amount: 12345,
        note: '50% off?',
      }),
    });
  });
  it('explains each rejection', () => {
    expect(error('')).toBe('EMPTY');
    expect(error('https://example.com')).toBe('NOT_UPI');
    expect(error('upi://mandate?pa=a1@bank')).toBe('NOT_UPI');
    expect(error('upi://pay?pn=X')).toBe('MISSING_PAYEE');
    expect(error('upi://pay?pa=nope')).toBe('INVALID_PAYEE');
    expect(error('upi://pay?pa=tara@bank&am=-5')).toBe('INVALID_AMOUNT');
    expect(error('upi://pay?pa=tara@bank&am=100000.01')).toBe('INVALID_AMOUNT');
    expect(error('upi://pay?pa=tara@bank&cu=USD')).toBe('UNSUPPORTED_CURRENCY');
    expect(error('upi://pay?pa=tara@bank&pa=evil@bank')).toBe('DUPLICATE_FIELD');
    expect(error('upi://pay?pa=%E0%A4%A')).toBe('MALFORMED');
    expect(error(`upi://pay?pa=tara@bank&tn=${'x'.repeat(3000)}`)).toBe('TOO_LONG');
  });
  it('treats a zero amount as open and strips direction overrides', () => {
    expect(parseUpiQr('upi://pay?pa=tara@bank&am=0&pn=Ta%E2%80%AEra')).toEqual({
      ok: true,
      value: expect.objectContaining({ amount: undefined, claimedName: 'Tara' }),
    });
  });
  it('ships fixtures the parser itself must refuse', () => {
    expect(TEST_QRS.filter((qr) => !parseUpiQr(qr.data).ok).map((qr) => qr.id)).toEqual(['tampered', 'website']);
  });
});

describe('payment state machine', () => {
  const settled: PaymentStatus[] = ['FAILED', 'DECLINED', 'REVERSED'];
  it('never leaves a closed state', () => {
    for (const from of settled)
      for (const to of ['CREATED', 'AWAITING_PIN', 'PENDING', 'SUCCESS', ...settled] as PaymentStatus[])
        expect(canTransition(from, to)).toBe(false);
    expect(canTransition('SUCCESS', 'FAILED')).toBe(false);
    expect(canTransition('SUCCESS', 'REVERSED')).toBe(true);
  });
  it('ignores an illegal move without touching the record', () => {
    const payment = { status: 'FAILED', timeline: [] } as unknown as Payment;
    expect(transition(payment, 'SUCCESS', 1)).toBe(payment);
  });
});
