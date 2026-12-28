import {
  toUpiError,
  type Balance,
  type Bank,
  type BindingStep,
  type DiscoveredAccount,
  type IssueCategory,
  type LinkedAccount,
  type Payment,
  type PaymentRequest,
  type SupportTicket,
  type TransactionQuery,
  type UpiProvider,
  type VerifiedPayee,
  type Vpa,
} from '@rupeza/core';
import type { PaymentsApi } from './PaymentsApi';

/**
 * What Rupeza needs from a licensed TPAP SDK, in Rupeza's words. These are NOT
 * Juspay method or action names; docs/juspay.md maps each one to the documented
 * SDK action. Whoever holds the SDK credentials implements this against the
 * version Juspay supplies, and nothing above it changes.
 */
export interface TpapBridge {
  isDeviceBound(): Promise<boolean>;
  bindDevice(onStep: (step: BindingStep) => void): Promise<void>;
  unbindDevice(): Promise<void>;
  listBanks(): Promise<Bank[]>;
  discoverAccounts(bankId: string): Promise<DiscoveredAccount[]>;
  linkAccount(account: DiscoveredAccount): Promise<LinkedAccount>;
  listAccounts(): Promise<LinkedAccount[]>;
  setDefaultAccount(accountId: string): Promise<void>;
  unlinkAccount(accountId: string): Promise<void>;
  listVpas(): Promise<Vpa[]>;
  createVpa(name: string): Promise<Vpa>;
  setPrimaryVpa(address: string): Promise<void>;
  removeVpa(address: string): Promise<void>;
  resolvePayee(vpa: string): Promise<VerifiedPayee>;
  listFrequentPayees(): Promise<VerifiedPayee[]>;
  /**
   * Opens the NPCI secure component for the PIN. Resolves when it closes, whatever the outcome.
   * Takes the backend's copy of the payment, so the amount and payee cannot differ from what was recorded.
   */
  collectAuthorization(payment: Payment): Promise<void>;
  checkBalance(accountId: string): Promise<Balance>;
  raiseIssue(paymentId: string, category: IssueCategory): Promise<SupportTicket>;
}

/**
 * The live adapter's shape, not a working integration. Accounts and the PIN
 * belong to the SDK; the record of a payment belongs to the backend.
 */
export class JuspayUpiProvider implements UpiProvider {
  readonly mode = 'live' as const;

  private readonly attempts = new Map<string, string>();
  private readonly running = new Map<string, Promise<Payment>>();
  private readonly opened = new Set<string>();

  constructor(
    private readonly sdk: TpapBridge,
    private readonly payments: PaymentsApi,
    /** Makes a random UUID. Passed in so this file needs no native module. */
    private readonly newAttempt: () => string,
  ) {}

  isDeviceBound = () => this.sdk.isDeviceBound();
  bindDevice = (onStep: (step: BindingStep) => void) => this.sdk.bindDevice(onStep);
  unbindDevice = () => this.sdk.unbindDevice();
  listBanks = () => this.sdk.listBanks();
  /** Counted by the backend before the SDK asks the bank, so a changed app or a second phone cannot go past the limit. */
  discoverAccounts = async (bankId: string) => {
    await this.payments.use('ACCOUNT_LOOKUP');
    return this.sdk.discoverAccounts(bankId);
  };
  linkAccount = (account: DiscoveredAccount) => this.sdk.linkAccount(account);
  listAccounts = () => this.sdk.listAccounts();
  setDefaultAccount = (accountId: string) => this.sdk.setDefaultAccount(accountId);
  unlinkAccount = (accountId: string) => this.sdk.unlinkAccount(accountId);
  listVpas = () => this.sdk.listVpas();
  createVpa = (name: string) => this.sdk.createVpa(name);
  setPrimaryVpa = (address: string) => this.sdk.setPrimaryVpa(address);
  removeVpa = (address: string) => this.sdk.removeVpa(address);
  resolvePayee = (vpa: string) => this.sdk.resolvePayee(vpa);
  listFrequentPayees = () => this.sdk.listFrequentPayees();
  checkBalance = async (accountId: string) => {
    await this.payments.use('BALANCE_CHECK');
    return this.sdk.checkBalance(accountId);
  };
  raiseIssue = (paymentId: string, category: IssueCategory) => this.sdk.raiseIssue(paymentId, category);

  getAllowance = () => this.payments.allowance();
  initiatePayment = (request: PaymentRequest) => this.payments.create(request);

  /**
   * Deliberately ignores what the SDK says happened. Anything on the phone can
   * be tampered with or cut short, so the backend asks the bank side and its
   * answer is the only one shown.
   */
  authorizePayment(paymentId: string): Promise<Payment> {
    // A second tap joins the first. It must not open another PIN screen, or ask the bank while one is open.
    let running = this.running.get(paymentId);
    if (!running) {
      running = this.authorize(paymentId).finally(() => this.running.delete(paymentId));
      this.running.set(paymentId, running);
    }
    return running;
  }

  private async authorize(paymentId: string): Promise<Payment> {
    const payment = await this.payments.get(paymentId);
    if (payment.status !== 'CREATED' && payment.status !== 'AWAITING_PIN') return payment;

    const attempt = this.attempts.get(paymentId) ?? this.newAttempt();
    this.attempts.set(paymentId, attempt);
    if (!this.opened.has(paymentId)) {
      let begun: Payment;
      try {
        // The backend must know before the PIN screen opens. If this fails, it stays shut and nothing is sent.
        begun = await this.payments.begin(paymentId, attempt);
      } catch (error) {
        if (toUpiError(error).code !== 'ALREADY_STARTED') throw error;
        // Another phone, or this one before a restart, got further. It may have paid.
        return this.outcome(payment);
      }
      if (begun.status !== 'AWAITING_PIN') return begun;
      this.opened.add(paymentId);
      try {
        await this.sdk.collectAuthorization(begun);
      } catch {
        // A crash or dismissal in the secure component does not prove the payment stopped.
      }
    }
    return this.outcome(payment);
  }

  /** After a PIN screen may have opened, losing the network means "unknown", never "not sent". */
  private outcome(payment: Payment): Promise<Payment> {
    return this.payments.refresh(payment.id).catch(() => ({ ...payment, status: 'PENDING' as const }));
  }

  refreshPayment = (paymentId: string) => this.payments.refresh(paymentId);
  getTransaction = (paymentId: string) => this.payments.get(paymentId);
  listTransactions = (query: TransactionQuery) => this.payments.list(query.limit, query.cursor);
}
