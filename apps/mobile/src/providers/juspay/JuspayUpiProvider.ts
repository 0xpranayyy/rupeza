import type {
  Balance,
  Bank,
  BindingStep,
  DiscoveredAccount,
  IssueCategory,
  LinkedAccount,
  Payment,
  PaymentRequest,
  SupportTicket,
  TransactionQuery,
  UpiProvider,
  VerifiedPayee,
  Vpa,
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

  constructor(
    private readonly sdk: TpapBridge,
    private readonly payments: PaymentsApi,
  ) {}

  isDeviceBound = () => this.sdk.isDeviceBound();
  bindDevice = (onStep: (step: BindingStep) => void) => this.sdk.bindDevice(onStep);
  unbindDevice = () => this.sdk.unbindDevice();
  listBanks = () => this.sdk.listBanks();
  discoverAccounts = (bankId: string) => this.sdk.discoverAccounts(bankId);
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
  checkBalance = (accountId: string) => this.sdk.checkBalance(accountId);
  raiseIssue = (paymentId: string, category: IssueCategory) => this.sdk.raiseIssue(paymentId, category);

  initiatePayment = (request: PaymentRequest) => this.payments.create(request);

  /**
   * Deliberately ignores what the SDK says happened. Anything on the phone can
   * be tampered with or cut short, so the backend asks the bank side and its
   * answer is the only one shown.
   */
  async authorizePayment(paymentId: string) {
    const payment = await this.payments.get(paymentId);
    if (payment.status !== 'CREATED') return payment;
    try {
      await this.sdk.collectAuthorization(payment);
    } catch {
      // A crash or dismissal in the secure component does not prove the payment stopped.
    }
    return this.payments.refresh(paymentId);
  }

  refreshPayment = (paymentId: string) => this.payments.refresh(paymentId);
  getTransaction = (paymentId: string) => this.payments.get(paymentId);
  listTransactions = (query: TransactionQuery) => this.payments.list(query.limit, query.cursor);
}
