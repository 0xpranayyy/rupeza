import type { Allowance } from './limits';
import type { Paise } from './money';
import type { Payment } from './payment';

export interface Bank {
  id: string;
  name: string;
  /** Two letters for the monogram. No bank logos are used. */
  short: string;
}

export interface DiscoveredAccount {
  id: string;
  bankId: string;
  maskedNumber: string;
  type: 'SAVINGS' | 'CURRENT';
  holderName: string;
}

export interface LinkedAccount extends DiscoveredAccount {
  bankName: string;
  bankShort: string;
  isDefault: boolean;
}

export interface Vpa {
  address: string;
  isPrimary: boolean;
}

export interface VerifiedPayee {
  vpa: string;
  /** Name confirmed by the provider, not the one a QR code or contact list claims. */
  verifiedName: string;
  isMerchant: boolean;
  category?: string;
}

export interface Profile {
  name: string;
  phone: string;
}

export type BindingStep = 'CHECKING_SIM' | 'SENDING_SMS' | 'CONFIRMING' | 'BOUND';

export interface PaymentRequest {
  /** Generated once per intent and reused on every retry of that intent. */
  idempotencyKey: string;
  payeeVpa: string;
  amount: Paise;
  accountId: string;
  note?: string;
  /** Set only after the user has confirmed they mean to pay the same person the same amount again. */
  allowDuplicate?: boolean;
}

export interface TransactionQuery {
  search?: string;
  filter?: 'ALL' | 'SENT' | 'RECEIVED' | 'PENDING' | 'FAILED';
  cursor?: string;
  limit?: number;
}

export interface TransactionPage {
  items: Payment[];
  nextCursor?: string;
}

export interface Balance {
  accountId: string;
  available: Paise;
  asOf: number;
}

export type IssueCategory = 'NOT_RECEIVED' | 'WRONG_PERSON' | 'AMOUNT_WRONG' | 'OTHER';

export interface SupportTicket {
  id: string;
  paymentId: string;
  category: IssueCategory;
  createdAt: number;
}

/**
 * Everything the UI may ask of a UPI stack. Screens depend on this interface
 * and nothing below it, so a licensed implementation can replace the simulator
 * without a screen changing.
 *
 * No method accepts a UPI PIN, OTP for a debit card, or card detail. In a live
 * implementation `authorizePayment` and `checkBalance` hand over to the NPCI
 * secure component, which collects the PIN outside this app's code.
 */
export interface UpiProvider {
  readonly mode: 'simulation' | 'live';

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

  /** What this person can still send. For explaining limits early; the payment itself is what enforces them. */
  getAllowance(): Promise<Allowance>;
  initiatePayment(request: PaymentRequest): Promise<Payment>;
  /**
   * Rejects only when nothing can have been sent, or with NETWORK_TIMEOUT when that is unknown and
   * `getTransaction` has the latest. Once a PIN screen has opened it must resolve, as PENDING if need be.
   */
  authorizePayment(paymentId: string): Promise<Payment>;
  /** Asks the authority. Never answers from what the app last believed. */
  refreshPayment(paymentId: string): Promise<Payment>;

  checkBalance(accountId: string): Promise<Balance>;
  listTransactions(query: TransactionQuery): Promise<TransactionPage>;
  getTransaction(paymentId: string): Promise<Payment>;
  raiseIssue(paymentId: string, category: IssueCategory): Promise<SupportTicket>;
}

/** Phone sign-in sits apart from UPI: in production it belongs to Rupeza's own backend. */
export interface AuthProvider {
  requestCode(
    phone: string,
  ): Promise<{ challengeId: string; /** Present only in simulation. */ simulatedCode?: string }>;
  verifyCode(challengeId: string, code: string): Promise<Profile>;
  restore(): Promise<Profile | null>;
  updateName(name: string): Promise<Profile>;
  signOut(): Promise<void>;
}
