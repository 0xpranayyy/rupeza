import type { Paise, PaymentStatus } from '@rupeza/core';
import type { Db } from './db';

/**
 * What Rupeza believes happened to people's money, in entries that are only ever added.
 *
 * Rupeza never holds money. Each entry records a movement a bank told us about, from one account to
 * another, so a movement can never have only one side. A mistake is put right by a further entry.
 */
export interface LedgerEntry {
  id: number;
  payment_id: string;
  kind: 'payment' | 'refund' | 'correction';
  from_account: string;
  to_account: string;
  amount: Paise;
  corrects: number | null;
  reason: string | null;
  made_by: string | null;
  approved_by: string | null;
  at: number;
}

interface Movement {
  id: string;
  user_id: string;
  account_id: string;
  payee_vpa: string;
  amount: Paise;
}

/** Two different people, and why. */
export interface Correction {
  reason: string;
  madeBy: string;
  approvedBy: string;
}

const payer = (payment: Movement) => `payer:${payment.user_id}:${payment.account_id}`;
const payee = (payment: Movement) => `payee:${payment.payee_vpa}`;
/** Money that left the payer and never reached the payee. */
const TRANSIT = 'transit';

export class Ledger {
  constructor(
    private readonly db: Db,
    private readonly now: () => number,
  ) {}

  /**
   * Call in the same transaction as the status change. An open or failed payment writes nothing: no
   * bank has said that money moved.
   */
  settle(payment: Movement, status: PaymentStatus): void {
    if (status === 'SUCCESS') this.add(payment, 'payment', payer(payment), payee(payment));
    if (status !== 'REVERSED') return;
    const paid = this.entries(payment.id).find((entry) => entry.kind === 'payment');
    if (!paid) this.add(payment, 'payment', payer(payment), TRANSIT);
    this.add(payment, 'refund', paid?.to_account ?? TRANSIT, payer(payment));
  }

  /** Cancels an entry with its exact opposite. An entry can be cancelled once. */
  cancel(entryId: number, correction: Correction): void {
    const entry = this.db.prepare('SELECT * FROM ledger_entries WHERE id = ?').get(entryId) as LedgerEntry | undefined;
    if (!entry) throw new Error('No such ledger entry.');
    if (entry.kind === 'correction') throw new Error('A correction cannot itself be cancelled.');
    this.insert(
      entry.payment_id,
      'correction',
      entry.to_account,
      entry.from_account,
      entry.amount,
      correction,
      entryId,
    );
  }

  /** Adds a payment the bank made and we had recorded as failed. */
  addMissing(paymentId: string, correction: Correction): void {
    const payment = this.db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId) as Movement | undefined;
    if (!payment) throw new Error('No such payment.');
    if (this.taken(paymentId) !== 0) throw new Error('The ledger already shows this money leaving.');
    this.insert(paymentId, 'correction', payer(payment), payee(payment), payment.amount, correction);
  }

  entries(paymentId: string): LedgerEntry[] {
    return this.db
      .prepare('SELECT * FROM ledger_entries WHERE payment_id = ? ORDER BY id')
      .all(paymentId) as unknown as LedgerEntry[];
  }

  /** How much of this payment is gone from the payer's account, after refunds and corrections. */
  taken(paymentId: string): number {
    const row = this.db
      .prepare(
        `SELECT coalesce(sum(CASE WHEN from_account LIKE 'payer:%' THEN amount ELSE 0 END), 0)
              - coalesce(sum(CASE WHEN to_account LIKE 'payer:%' THEN amount ELSE 0 END), 0) AS taken
         FROM ledger_entries WHERE payment_id = ?`,
      )
      .get(paymentId) as { taken: number };
    return row.taken;
  }

  private add(payment: Movement, kind: 'payment' | 'refund', from: string, to: string) {
    this.insert(payment.id, kind, from, to, payment.amount);
  }

  private insert(
    paymentId: string,
    kind: LedgerEntry['kind'],
    from: string,
    to: string,
    amount: number,
    correction?: Correction,
    corrects?: number,
  ) {
    this.db
      .prepare(
        `INSERT INTO ledger_entries (payment_id, kind, from_account, to_account, amount, corrects, reason, made_by, approved_by, at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        paymentId,
        kind,
        from,
        to,
        amount,
        corrects ?? null,
        correction?.reason.trim() ?? null,
        correction?.madeBy ?? null,
        correction?.approvedBy ?? null,
        this.now(),
      );
  }
}
