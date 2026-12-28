import { UpiError } from '../errors';
import {
  COUNTS_TOWARDS_LIMIT,
  DAILY,
  limitReached,
  LIMIT_WINDOW,
  USES,
  type Allowance,
  type LimitedUse,
} from '../limits';
import { MAX_PAYMENT, MIN_PAYMENT, paise, type Paise } from '../money';
import { isSettled, transition, type Payment } from '../payment';
import type {
  AuthProvider,
  Balance,
  Bank,
  BindingStep,
  DiscoveredAccount,
  IssueCategory,
  LinkedAccount,
  PaymentRequest,
  Profile,
  SupportTicket,
  TransactionPage,
  TransactionQuery,
  UpiProvider,
  VerifiedPayee,
  Vpa,
} from '../provider';
import { cleanText } from '../qr';
import { MemoryStore, type KeyValueStore } from '../storage';
import { TEST_HANDLE, isTestVpa, isValidVpa, isValidVpaName, normalizeVpa } from '../vpa';
import {
  SCENARIOS,
  SEED_HISTORY,
  TEST_BANKS,
  TEST_CODE,
  TEST_IDENTITIES,
  TEST_PAYEES,
  findTestPayee,
  scenarioStep,
  type TestIdentity,
} from './fixtures';

// Provided by every JS runtime we target; core pulls in neither DOM nor Node types.
declare function setTimeout(callback: () => void, ms: number): unknown;

const STORAGE_KEY = 'rupeza.simulation.v1';
const DUPLICATE_WINDOW = 2 * 60_000;
const CODE_LIFETIME = 5 * 60_000;
const MAX_CODE_ATTEMPTS = 5;
const HOUR = 3_600_000;

interface StoredPayment {
  payment: Payment;
  /** Absent on seeded history, which has no idempotency key to replay. */
  key?: string;
  fingerprint?: string;
  replies: number;
  debited: boolean;
}

interface Ledger {
  profile: Profile | null;
  phone: string | null;
  bound: boolean;
  bindingAttempts: number;
  balances: Record<string, number>;
  linked: string[];
  defaultAccountId: string | null;
  vpas: Vpa[];
  payments: StoredPayment[];
  tickets: SupportTicket[];
  /** Missing from records saved before there were limits. */
  uses?: { kind: LimitedUse; at: number }[];
  sequence: number;
}

const emptyLedger = (): Ledger => ({
  profile: null,
  phone: null,
  bound: false,
  bindingAttempts: 0,
  balances: {},
  linked: [],
  defaultAccountId: null,
  vpas: [],
  payments: [],
  tickets: [],
  sequence: 0,
});

export interface MockOptions {
  store?: KeyValueStore;
  now?: () => number;
  /** Injected so tests run without waiting. */
  sleep?: (ms: number) => Promise<void>;
  latency?: number;
}

/**
 * A complete UPI stack that moves no money. The same inputs always give the
 * same outcome: the payee's address selects the scenario, and only the clock
 * and the ledger's own counter feed identifiers.
 */
export class MockUpiProvider implements UpiProvider, AuthProvider {
  readonly mode = 'simulation' as const;
  /** Flipped from the test bench to exercise the offline paths without airplane mode. */
  offline = false;

  private ledger: Ledger = emptyLedger();
  private loading: Promise<void> | null = null;
  private challenge: { id: string; phone: string; expiresAt: number; attempts: number } | null = null;
  private readonly store: KeyValueStore;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly latency: number;

  constructor(options: MockOptions = {}) {
    this.store = options.store ?? new MemoryStore();
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.latency = options.latency ?? 260;
  }

  // Sign-in

  async requestCode(phone: string) {
    await this.network();
    if (!TEST_IDENTITIES.some((identity) => identity.phone === phone)) throw new UpiError('INVALID_PHONE');
    const id = `challenge-${++this.ledger.sequence}`;
    this.challenge = { id, phone, expiresAt: this.now() + CODE_LIFETIME, attempts: 0 };
    return { challengeId: id, simulatedCode: TEST_CODE };
  }

  async verifyCode(challengeId: string, code: string) {
    await this.network();
    const challenge = this.challenge;
    if (!challenge || challenge.id !== challengeId || this.now() > challenge.expiresAt)
      throw new UpiError('CODE_EXPIRED');
    if (++challenge.attempts > MAX_CODE_ATTEMPTS) throw new UpiError('TOO_MANY_ATTEMPTS');
    if (code !== TEST_CODE) throw new UpiError('INVALID_CODE');
    this.challenge = null;

    // Signing back in on the same number keeps its ledger; another number starts clean.
    if (this.ledger.phone !== challenge.phone) {
      this.ledger = { ...emptyLedger(), sequence: this.ledger.sequence };
      this.ledger.phone = challenge.phone;
      const identity = this.identity();
      this.ledger.balances = Object.fromEntries(identity.accounts.map((entry) => [entry.id, entry.opening]));
      this.ledger.vpas = [{ address: `${identity.vpaName}@${TEST_HANDLE}`, isPrimary: true }];
    }
    this.ledger.profile ??= { name: this.identity().name, phone: challenge.phone };
    await this.save();
    return this.ledger.profile;
  }

  async restore() {
    await this.load();
    return this.ledger.profile;
  }

  async updateName(name: string) {
    await this.network();
    const cleaned = cleanText(name, 60);
    if (!cleaned || !this.ledger.profile) throw new UpiError('UNKNOWN');
    this.ledger.profile = { ...this.ledger.profile, name: cleaned };
    await this.save();
    return this.ledger.profile;
  }

  async signOut() {
    await this.load();
    this.ledger.profile = null;
    this.ledger.bound = false;
    await this.save();
  }

  /** Wipes every synthetic record, back to first launch. */
  async reset() {
    this.ledger = emptyLedger();
    this.challenge = null;
    await this.store.remove(STORAGE_KEY);
  }

  // Device

  async isDeviceBound() {
    await this.load();
    return this.ledger.bound;
  }

  async bindDevice(onStep: (step: BindingStep) => void) {
    onStep('CHECKING_SIM');
    await this.network(3);
    onStep('SENDING_SMS');
    await this.network(4);
    if (this.identity().bindingFailsOnce && this.ledger.bindingAttempts++ === 0) {
      await this.save();
      throw new UpiError('BINDING_FAILED');
    }
    onStep('CONFIRMING');
    await this.network(3);
    this.ledger.bound = true;
    await this.save();
    onStep('BOUND');
  }

  async unbindDevice() {
    await this.network();
    this.ledger.bound = false;
    await this.save();
  }

  // Accounts

  async listBanks(): Promise<Bank[]> {
    await this.network();
    return [...TEST_BANKS];
  }

  async discoverAccounts(bankId: string): Promise<DiscoveredAccount[]> {
    await this.network(3);
    this.requireBound();
    await this.use('ACCOUNT_LOOKUP');
    const found = this.identity().accounts.filter((entry) => entry.bankId === bankId);
    if (found.length === 0) throw new UpiError('NO_ACCOUNTS');
    return found.map(({ opening: _opening, ...rest }) => rest);
  }

  async linkAccount(account: DiscoveredAccount): Promise<LinkedAccount> {
    await this.network();
    this.requireBound();
    if (!this.identity().accounts.some((entry) => entry.id === account.id)) throw new UpiError('ACCOUNT_NOT_FOUND');
    if (!this.ledger.linked.includes(account.id)) {
      this.ledger.linked.push(account.id);
      if (this.ledger.linked.length === 1) this.seedHistory(account.id);
    }
    this.ledger.defaultAccountId ??= account.id;
    await this.save();
    return this.linkedAccount(account.id);
  }

  async listAccounts() {
    await this.network();
    return this.ledger.linked
      .map((id) => this.linkedAccount(id))
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  }

  async setDefaultAccount(accountId: string) {
    await this.network();
    this.linkedAccount(accountId);
    this.ledger.defaultAccountId = accountId;
    await this.save();
  }

  async unlinkAccount(accountId: string) {
    await this.network();
    this.linkedAccount(accountId);
    if (this.ledger.linked.length === 1) throw new UpiError('LAST_ACCOUNT');
    this.ledger.linked = this.ledger.linked.filter((id) => id !== accountId);
    if (this.ledger.defaultAccountId === accountId) this.ledger.defaultAccountId = this.ledger.linked[0]!;
    await this.save();
  }

  async checkBalance(accountId: string): Promise<Balance> {
    await this.network(3);
    this.requireBound();
    this.linkedAccount(accountId);
    await this.use('BALANCE_CHECK');
    return { accountId, available: paise(this.ledger.balances[accountId]!), asOf: this.now() };
  }

  // UPI IDs

  async listVpas() {
    await this.network();
    return [...this.ledger.vpas].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  }

  async createVpa(name: string) {
    await this.network();
    if (!isValidVpaName(name)) throw new UpiError('INVALID_VPA');
    const address = `${normalizeVpa(name)}@${TEST_HANDLE}`;
    if (findTestPayee(address) || this.ledger.vpas.some((vpa) => vpa.address === address))
      throw new UpiError('VPA_TAKEN');
    const created: Vpa = { address, isPrimary: false };
    this.ledger.vpas.push(created);
    await this.save();
    return created;
  }

  async setPrimaryVpa(address: string) {
    await this.network();
    if (!this.ledger.vpas.some((vpa) => vpa.address === address)) throw new UpiError('VPA_NOT_FOUND');
    this.ledger.vpas = this.ledger.vpas.map((vpa) => ({ ...vpa, isPrimary: vpa.address === address }));
    await this.save();
  }

  async removeVpa(address: string) {
    await this.network();
    if (this.ledger.vpas.find((vpa) => vpa.address === address)?.isPrimary) throw new UpiError('PRIMARY_VPA');
    this.ledger.vpas = this.ledger.vpas.filter((vpa) => vpa.address !== address);
    await this.save();
  }

  // Payees

  async resolvePayee(input: string): Promise<VerifiedPayee> {
    await this.network();
    const vpa = normalizeVpa(input);
    if (!isValidVpa(vpa)) throw new UpiError('INVALID_VPA');
    if (!isTestVpa(vpa)) throw new UpiError('VPA_NOT_SIMULATED');
    if (this.ledger.vpas.some((own) => own.address === vpa)) throw new UpiError('SELF_PAYMENT');
    const entry = findTestPayee(vpa);
    if (!entry) throw new UpiError('VPA_NOT_FOUND');
    return { vpa, verifiedName: entry.name, isMerchant: entry.isMerchant, category: entry.category };
  }

  async listFrequentPayees(): Promise<VerifiedPayee[]> {
    await this.network();
    return TEST_PAYEES.map((entry) => ({
      vpa: entry.vpa,
      verifiedName: entry.name,
      isMerchant: entry.isMerchant,
      category: entry.category,
    }));
  }

  // Payments

  async getAllowance(): Promise<Allowance> {
    await this.network();
    return this.allowance();
  }

  async initiatePayment(request: PaymentRequest): Promise<Payment> {
    await this.network();
    this.requireBound();
    const vpa = normalizeVpa(request.payeeVpa);
    const fingerprint = JSON.stringify([vpa, request.amount, request.accountId, request.note ?? '']);

    const replay = this.ledger.payments.find((entry) => entry.key === request.idempotencyKey);
    if (replay) {
      if (replay.fingerprint !== fingerprint) throw new UpiError('IDEMPOTENCY_CONFLICT');
      return replay.payment;
    }

    if (!Number.isSafeInteger(request.amount) || request.amount < MIN_PAYMENT) throw new UpiError('INVALID_AMOUNT');
    if (request.amount > MAX_PAYMENT) throw new UpiError('LIMIT_EXCEEDED');
    this.linkedAccount(request.accountId);
    if (this.ledger.vpas.some((own) => own.address === vpa)) throw new UpiError('SELF_PAYMENT');
    const entry = findTestPayee(vpa);
    if (!entry) throw new UpiError(isTestVpa(vpa) ? 'VPA_NOT_FOUND' : 'VPA_NOT_SIMULATED');

    const at = this.now();
    const twin = this.ledger.payments.find(
      ({ payment, key }) =>
        key !== undefined &&
        payment.counterparty.vpa === vpa &&
        payment.amount === request.amount &&
        at - payment.createdAt < DUPLICATE_WINDOW &&
        (payment.status === 'PENDING' || payment.status === 'SUCCESS'),
    );
    if (twin && !request.allowDuplicate) throw new UpiError('DUPLICATE_SUSPECTED');

    const over = limitReached(this.allowance(), request.amount);
    if (over) throw new UpiError(over);

    const payment: Payment = {
      id: this.nextId(),
      direction: 'SENT',
      counterparty: { vpa, name: entry.name, isMerchant: entry.isMerchant },
      amount: request.amount,
      note: cleanText(request.note, 80),
      status: 'CREATED',
      createdAt: at,
      updatedAt: at,
      accountId: request.accountId,
      timeline: [{ status: 'CREATED', at }],
      simulated: true,
    };
    this.ledger.payments.unshift({ payment, key: request.idempotencyKey, fingerprint, replies: 0, debited: false });
    await this.save();
    return payment;
  }

  async authorizePayment(paymentId: string): Promise<Payment> {
    if (this.offline) throw new UpiError('OFFLINE');
    this.requireBound();
    const entry = this.stored(paymentId);
    // A second tap, or a retry after a dropped reply, must never debit again.
    if (entry.payment.status !== 'CREATED') return entry.payment;

    // Again, because others may have been approved since this one was made.
    const over = limitReached(this.allowance(), entry.payment.amount);
    if (over) throw new UpiError(over);

    const available = this.ledger.balances[entry.payment.accountId] ?? 0;
    const scenario = SCENARIOS[this.scenarioOf(entry)];
    if (available < entry.payment.amount) {
      entry.payment = transition(entry.payment, 'FAILED', this.now(), 'INSUFFICIENT_FUNDS');
    } else {
      if (scenario.debitsAtOnce) this.debit(entry);
      this.applyReply(entry);
    }
    await this.save();
    await this.sleep(this.latency * 4);
    if (scenario.throwsTimeout && !isSettled(entry.payment.status)) throw new UpiError('NETWORK_TIMEOUT');
    return entry.payment;
  }

  async refreshPayment(paymentId: string): Promise<Payment> {
    await this.network(2);
    const entry = this.stored(paymentId);
    if (entry.payment.status === 'PENDING' && entry.key !== undefined) {
      this.applyReply(entry);
      await this.save();
    }
    return entry.payment;
  }

  async getTransaction(paymentId: string) {
    await this.load();
    return this.stored(paymentId).payment;
  }

  async listTransactions(query: TransactionQuery): Promise<TransactionPage> {
    await this.network();
    const { filter = 'ALL', limit = 20, cursor } = query;
    const search = query.search?.trim().toLowerCase();
    const digits = search?.replace(/[₹,\s]/g, '');
    const matches = this.ledger.payments
      .map((entry) => entry.payment)
      // An intent the user backed out of before approving is not a transaction.
      .filter((payment) => payment.status !== 'CREATED')
      .filter((payment) => {
        switch (filter) {
          case 'SENT':
          case 'RECEIVED':
            return payment.direction === filter && payment.status === 'SUCCESS';
          case 'PENDING':
            return payment.status === 'PENDING';
          case 'FAILED':
            return payment.status === 'FAILED' || payment.status === 'DECLINED' || payment.status === 'REVERSED';
          default:
            return true;
        }
      })
      .filter(
        (payment) =>
          !search ||
          payment.counterparty.name.toLowerCase().includes(search) ||
          payment.counterparty.vpa.includes(search) ||
          payment.note?.toLowerCase().includes(search) ||
          payment.bankReference?.toLowerCase().includes(search) ||
          (digits !== undefined && /^\d+$/.test(digits) && String(Math.floor(payment.amount / 100)).startsWith(digits)),
      )
      .sort((a, b) => b.createdAt - a.createdAt);
    const start = cursor ? matches.findIndex((payment) => payment.id === cursor) + 1 : 0;
    const items = matches.slice(start, start + limit);
    return { items, nextCursor: start + limit < matches.length ? items[items.length - 1]?.id : undefined };
  }

  async raiseIssue(paymentId: string, category: IssueCategory): Promise<SupportTicket> {
    await this.network(2);
    this.stored(paymentId);
    const existing = this.ledger.tickets.find(
      (ticket) => ticket.paymentId === paymentId && ticket.category === category,
    );
    if (existing) return existing;
    const ticket: SupportTicket = {
      id: `SIM-HELP-${++this.ledger.sequence}`,
      paymentId,
      category,
      createdAt: this.now(),
    };
    this.ledger.tickets.push(ticket);
    await this.save();
    return ticket;
  }

  // Internals

  private load(): Promise<void> {
    this.loading ??= (async () => {
      try {
        const saved = await this.store.get(STORAGE_KEY);
        if (saved) this.ledger = { ...emptyLedger(), ...(JSON.parse(saved) as Ledger) };
      } catch {
        // Synthetic data only: an unreadable ledger restarts the simulation.
        this.ledger = emptyLedger();
      }
    })();
    return this.loading;
  }

  private save() {
    return this.store.set(STORAGE_KEY, JSON.stringify(this.ledger));
  }

  private async network(weight = 1) {
    await this.load();
    if (this.offline) throw new UpiError('OFFLINE');
    await this.sleep(this.latency * weight);
  }

  private identity(): TestIdentity {
    const identity = TEST_IDENTITIES.find((entry) => entry.phone === this.ledger.phone);
    if (!identity) throw new UpiError('SESSION_EXPIRED');
    return identity;
  }

  private requireBound() {
    if (!this.ledger.bound) throw new UpiError('DEVICE_NOT_BOUND');
  }

  private linkedAccount(id: string): LinkedAccount {
    const found = this.identity().accounts.find((entry) => entry.id === id);
    if (!found || !this.ledger.linked.includes(id)) throw new UpiError('ACCOUNT_NOT_FOUND');
    const { opening: _opening, ...rest } = found;
    const bank = TEST_BANKS.find((entry) => entry.id === found.bankId)!;
    return { ...rest, bankName: bank.name, bankShort: bank.short, isDefault: this.ledger.defaultAccountId === id };
  }

  private stored(id: string): StoredPayment {
    const entry = this.ledger.payments.find((candidate) => candidate.payment.id === id);
    if (!entry) throw new UpiError('PAYMENT_NOT_FOUND');
    return entry;
  }

  private scenarioOf(entry: StoredPayment) {
    return findTestPayee(entry.payment.counterparty.vpa)?.scenario ?? 'FAILED';
  }

  private applyReply(entry: StoredPayment) {
    const step = scenarioStep(this.scenarioOf(entry), entry.replies++);
    if (step.status === entry.payment.status) return;
    entry.payment = transition(entry.payment, step.status, this.now(), step.reason);
    entry.payment.bankReference ??= `SIM${String(++this.ledger.sequence).padStart(9, '0')}`;
    if (step.status === 'REVERSED' && entry.debited) {
      this.move(entry.payment.accountId, entry.payment.amount);
      entry.debited = false;
    }
  }

  private debit(entry: StoredPayment) {
    if (entry.debited) return;
    this.move(entry.payment.accountId, -entry.payment.amount as Paise);
    entry.debited = true;
  }

  private move(accountId: string, amount: Paise) {
    this.ledger.balances[accountId] = paise((this.ledger.balances[accountId] ?? 0) + amount);
  }

  private nextId() {
    return `sim_${String(++this.ledger.sequence).padStart(6, '0')}`;
  }

  private allowance(): Allowance {
    const asOf = this.now();
    const recent = this.ledger.payments
      .map((entry) => entry.payment)
      .filter(
        (payment) =>
          payment.direction === 'SENT' &&
          COUNTS_TOWARDS_LIMIT.includes(payment.status) &&
          payment.createdAt > asOf - LIMIT_WINDOW,
      )
      .map((payment) => ({ amount: payment.amount, at: payment.createdAt }));
    return { asOf, amount: DAILY.amount, payments: DAILY.payments, recent };
  }

  private async use(kind: LimitedUse) {
    const at = this.now();
    const recent = (this.ledger.uses ?? []).filter((use) => use.at > at - LIMIT_WINDOW);
    if (recent.filter((use) => use.kind === kind).length >= USES[kind].max) throw new UpiError(USES[kind].error);
    this.ledger.uses = [...recent, { kind, at }];
    await this.save();
  }

  private seedHistory(accountId: string) {
    if (!this.identity().hasHistory || this.ledger.payments.length > 0) return;
    const now = this.now();
    this.ledger.payments = SEED_HISTORY.map(([hoursAgo, local, rupees, direction, status, note]) => {
      const entry = findTestPayee(`${local}@${TEST_HANDLE}`)!;
      const at = now - hoursAgo * HOUR;
      const reason =
        status === 'DECLINED'
          ? 'DECLINED_BY_BANK'
          : status === 'FAILED' || status === 'REVERSED'
            ? 'PAYEE_BANK_UNAVAILABLE'
            : undefined;
      const payment: Payment = {
        id: this.nextId(),
        direction,
        counterparty: { vpa: entry.vpa, name: entry.name, isMerchant: entry.isMerchant },
        amount: paise(rupees * 100),
        note,
        status,
        reason,
        createdAt: at,
        updatedAt: at + 2000,
        accountId,
        bankReference: `SIM${String(++this.ledger.sequence).padStart(9, '0')}`,
        timeline: [
          { status: 'CREATED', at },
          ...(status === 'REVERSED' ? [{ status: 'PENDING' as const, at: at + 1000 }] : []),
          { status, at: at + 2000 },
        ],
        simulated: true,
      };
      return { payment, replies: 0, debited: false };
    });
  }
}
