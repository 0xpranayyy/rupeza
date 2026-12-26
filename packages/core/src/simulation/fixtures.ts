import { paise, type Paise } from '../money';
import type { FailureReason, PaymentStatus } from '../payment';
import type { Bank, DiscoveredAccount } from '../provider';
import { buildUpiQr } from '../qr';

export type Scenario = 'SUCCESS' | 'PENDING' | 'STUCK' | 'FAILED' | 'DECLINED' | 'TIMEOUT' | 'REVERSAL';

export interface ScenarioStep {
  status: PaymentStatus;
  reason?: FailureReason;
}

/**
 * What the simulated bank answers, in order: the first entry is the reply to
 * authorization, each later one the reply to the next status check. The last
 * entry repeats. `throwsTimeout` drops the authorization reply on the floor.
 */
export const SCENARIOS: Record<
  Scenario,
  { steps: readonly ScenarioStep[]; debitsAtOnce: boolean; throwsTimeout?: boolean }
> = {
  SUCCESS: { steps: [{ status: 'SUCCESS' }], debitsAtOnce: true },
  PENDING: {
    steps: [{ status: 'PENDING' }, { status: 'PENDING' }, { status: 'PENDING' }, { status: 'SUCCESS' }],
    debitsAtOnce: true,
  },
  STUCK: { steps: [{ status: 'PENDING' }], debitsAtOnce: true },
  FAILED: { steps: [{ status: 'FAILED', reason: 'PAYEE_BANK_UNAVAILABLE' }], debitsAtOnce: false },
  DECLINED: { steps: [{ status: 'DECLINED', reason: 'DECLINED_BY_BANK' }], debitsAtOnce: false },
  TIMEOUT: {
    steps: [
      { status: 'PENDING' },
      { status: 'PENDING' },
      { status: 'PENDING' },
      { status: 'FAILED', reason: 'NETWORK_TIMEOUT' },
    ],
    debitsAtOnce: false,
    throwsTimeout: true,
  },
  REVERSAL: {
    steps: [
      { status: 'PENDING' },
      { status: 'PENDING' },
      { status: 'PENDING' },
      { status: 'REVERSED', reason: 'PAYEE_BANK_UNAVAILABLE' },
    ],
    debitsAtOnce: true,
  },
};

export function scenarioStep(scenario: Scenario, index: number): ScenarioStep {
  const { steps } = SCENARIOS[scenario];
  return steps[Math.min(index, steps.length - 1)]!;
}

export interface TestPayee {
  vpa: string;
  name: string;
  isMerchant: boolean;
  category?: string;
  scenario: Scenario;
  /** What a tester should expect, shown beside its QR code. */
  outcome: string;
}

const payee = (local: string, name: string, scenario: Scenario, outcome: string, category?: string): TestPayee => ({
  vpa: `${local}@rupezatest`,
  name,
  scenario,
  outcome,
  isMerchant: category !== undefined,
  category,
});

export const TEST_PAYEES: readonly TestPayee[] = [
  payee('meghdoot.chai', 'Meghdoot Chai', 'SUCCESS', 'Payment succeeds', 'Tea stall'),
  payee('ishaan', 'Ishaan Verma', 'SUCCESS', 'Payment succeeds'),
  payee('tara', 'Tara Kulkarni', 'SUCCESS', 'Payment succeeds'),
  payee('noor', 'Noor Siddiqui', 'SUCCESS', 'Payment succeeds'),
  payee('devika', 'Devika Rao', 'SUCCESS', 'Payment succeeds'),
  payee('sunday.sabzi', 'Sunday Sabzi', 'SUCCESS', 'Payment succeeds', 'Vegetables'),
  payee('monsoon.books', 'Monsoon Books', 'PENDING', 'Stays pending, then succeeds when you check', 'Bookshop'),
  payee('nightowl.meds', 'Night Owl Medicals', 'STUCK', 'Stays pending for good', 'Pharmacy'),
  payee('copper.kettle', 'Copper Kettle', 'FAILED', 'Fails: receiving bank is down', 'Cafe'),
  payee('paper.lantern', 'Paper Lantern', 'DECLINED', 'Your bank declines it', 'Restaurant'),
  payee('hilltop.fuel', 'Hilltop Fuel', 'TIMEOUT', 'Times out, then resolves as not charged', 'Fuel'),
  payee('bluebird.cabs', 'Bluebird Cabs', 'REVERSAL', 'Money leaves, then comes back', 'Transport'),
];

export function findTestPayee(vpa: string): TestPayee | undefined {
  return TEST_PAYEES.find((entry) => entry.vpa === vpa);
}

/** Fictional banks. Real bank names would imply a partnership that does not exist. */
export const TEST_BANKS: readonly Bank[] = [
  { id: 'saffron', name: 'Saffron Test Bank', short: 'SF' },
  { id: 'neem', name: 'Neem Test Bank', short: 'NM' },
  { id: 'deccan', name: 'Deccan Demo Bank', short: 'DD' },
  { id: 'harbour', name: 'Harbour Sample Bank', short: 'HS' },
];

export interface TestIdentity {
  phone: string;
  name: string;
  vpaName: string;
  about: string;
  accounts: readonly (DiscoveredAccount & { opening: Paise })[];
  bindingFailsOnce?: boolean;
  hasHistory: boolean;
}

const account = (
  id: string,
  bankId: string,
  last4: string,
  holderName: string,
  rupees: number,
  type: 'SAVINGS' | 'CURRENT' = 'SAVINGS',
) => ({
  id,
  bankId,
  maskedNumber: `•••• ${last4}`,
  type,
  holderName,
  opening: paise(rupees * 100),
});

/** Indian mobile numbers start 6 to 9, so these cannot belong to anyone. */
export const TEST_IDENTITIES: readonly TestIdentity[] = [
  {
    phone: '5550000001',
    name: 'Aarohi Mehta',
    vpaName: 'aarohi',
    about: 'Two banks, payment history',
    accounts: [
      account('acc-saffron-4821', 'saffron', '4821', 'Aarohi Mehta', 48_250),
      account('acc-neem-0937', 'neem', '0937', 'Aarohi Mehta', 6_400),
      account('acc-saffron-7710', 'saffron', '7710', 'Aarohi Mehta', 1_82_000, 'CURRENT'),
    ],
    hasHistory: true,
  },
  {
    phone: '5550000002',
    name: 'Kabir Nair',
    vpaName: 'kabir',
    about: 'New user with only ₹40 at Neem',
    accounts: [account('acc-neem-2214', 'neem', '2214', 'Kabir Nair', 40)],
    hasHistory: false,
  },
  {
    phone: '5550000003',
    name: 'Zoya Fernandes',
    vpaName: 'zoya',
    about: 'No bank account on this number',
    accounts: [],
    hasHistory: false,
  },
  {
    phone: '5550000004',
    name: 'Rohan Das',
    vpaName: 'rohan',
    about: 'Device check fails once',
    accounts: [account('acc-deccan-5602', 'deccan', '5602', 'Rohan Das', 12_500)],
    bindingFailsOnce: true,
    hasHistory: false,
  },
];

export const TEST_CODE = '246810';

export interface TestQr {
  id: string;
  title: string;
  outcome: string;
  data: string;
}

const qrFor = (vpa: string, amount?: number, note?: string): TestQr => {
  const entry = findTestPayee(vpa)!;
  return {
    id: vpa,
    title: entry.name,
    outcome: entry.outcome,
    data: buildUpiQr({
      payeeVpa: vpa,
      name: entry.name,
      amount: amount === undefined ? undefined : paise(amount * 100),
      note,
    }),
  };
};

export const TEST_QRS: readonly TestQr[] = [
  qrFor('meghdoot.chai@rupezatest', 30, 'Two cutting chai'),
  qrFor('sunday.sabzi@rupezatest'),
  qrFor('monsoon.books@rupezatest', 499),
  qrFor('nightowl.meds@rupezatest', 180),
  qrFor('copper.kettle@rupezatest', 220),
  qrFor('paper.lantern@rupezatest', 1450),
  qrFor('hilltop.fuel@rupezatest', 500),
  qrFor('bluebird.cabs@rupezatest', 340),
  {
    id: 'unknown',
    title: 'Unknown shop',
    outcome: 'Address does not exist',
    data: 'upi://pay?pa=nobody.here@rupezatest&pn=Unknown%20shop&cu=INR',
  },
  {
    id: 'real-handle',
    title: 'Code from outside the test directory',
    outcome: 'Refused in simulation',
    data: 'upi://pay?pa=someone@examplebank&pn=Someone&cu=INR',
  },
  {
    id: 'tampered',
    title: 'Tampered code',
    outcome: 'Refused: two payees in one code',
    data: 'upi://pay?pa=meghdoot.chai@rupezatest&pn=Meghdoot%20Chai&pa=copper.kettle@rupezatest',
  },
  { id: 'website', title: 'Website link', outcome: 'Refused: not a UPI code', data: 'https://example.com/menu' },
];

/** Hours ago, counterparty, rupees, direction, status, note. */
export const SEED_HISTORY: readonly [number, string, number, 'SENT' | 'RECEIVED', PaymentStatus, string?][] = [
  [2, 'meghdoot.chai', 40, 'SENT', 'SUCCESS'],
  [5, 'ishaan', 1200, 'RECEIVED', 'SUCCESS', 'Concert tickets'],
  [21, 'sunday.sabzi', 312, 'SENT', 'SUCCESS'],
  [27, 'copper.kettle', 260, 'SENT', 'FAILED'],
  [30, 'tara', 850, 'SENT', 'SUCCESS', 'Dinner on Saturday'],
  [52, 'bluebird.cabs', 418, 'SENT', 'REVERSED'],
  [75, 'noor', 2400, 'RECEIVED', 'SUCCESS', 'Electricity share'],
  [98, 'monsoon.books', 699, 'SENT', 'SUCCESS'],
  [146, 'devika', 5000, 'SENT', 'SUCCESS', 'Rent, my half'],
  [170, 'paper.lantern', 1890, 'SENT', 'DECLINED'],
  [214, 'meghdoot.chai', 60, 'SENT', 'SUCCESS'],
  [290, 'ishaan', 350, 'SENT', 'SUCCESS', 'Badminton court'],
  [410, 'noor', 780, 'SENT', 'SUCCESS'],
  [505, 'sunday.sabzi', 274, 'SENT', 'SUCCESS'],
  [640, 'tara', 1600, 'RECEIVED', 'SUCCESS', 'Trip settle up'],
];
