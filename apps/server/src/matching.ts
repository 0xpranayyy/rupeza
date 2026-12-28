import type { Paise } from '@rupeza/core';
import { atomically, type Db } from './db';
import type { BankRecord, PspGateway } from './gateway';
import type { Ledger } from './ledger';
import type { PaymentService } from './payments';

const DAY = 24 * 60 * 60_000;
const INDIA = 5.5 * 60 * 60_000;
/** The bank's clock and ours differ a little, so records from just after midnight are read too. */
const OVERLAP = 60 * 60_000;
const RETRY = 15 * 60_000;

export type DifferenceKind =
  /** The bank moved money for a payment we have never heard of. */
  | 'UNKNOWN_PAYMENT'
  /** The bank took the money more than once. */
  | 'CHARGED_TWICE'
  | 'WRONG_AMOUNT'
  | 'WRONG_REFERENCE'
  /** The bank took money and our ledger says it did not. */
  | 'ONLY_AT_BANK'
  /** Our ledger says money moved and the bank does not. */
  | 'ONLY_IN_LEDGER';

export interface Difference {
  id: number;
  payment_id: string;
  kind: DifferenceKind;
  day: string;
  found_at: number;
  resolved_at: number | null;
  resolved_by: string | null;
  resolution: string | null;
}

export interface MatchingRun {
  day: string;
  result: 'matched' | 'differences' | 'failed';
  bankRecords: number;
  settled: number;
  differences: DifferenceKind[];
}

/** Days are Indian days, wherever the server's clock is set. */
export const indianDay = (at: number) => new Date(at + INDIA).toISOString().slice(0, 10);
const startOf = (day: string) => Date.parse(`${day}T00:00:00Z`) - INDIA;

/** Compares each finished day with the bank's own records. Differences are for a person: nothing is corrected here. */
export class DailyMatching {
  constructor(
    private readonly db: Db,
    private readonly gateway: PspGateway,
    private readonly payments: PaymentService,
    private readonly ledger: Ledger,
    private readonly now: () => number,
    private readonly deadline = 60_000,
  ) {}

  /** Matches every finished day still waiting, oldest first. Safe to call as often as you like. */
  async catchUp(): Promise<MatchingRun[]> {
    const last = this.db.prepare('SELECT * FROM matching_runs ORDER BY id DESC LIMIT 1').get() as
      { day: string; result: string; at: number } | undefined;
    if (last?.result === 'failed' && this.now() - last.at < RETRY) return [];
    const done = this.db.prepare("SELECT max(day) AS day FROM matching_runs WHERE result != 'failed'").get() as {
      day: string | null;
    };
    const first = this.db.prepare('SELECT min(created_at) AS at FROM payments').get() as { at: number | null };
    if (!done.day && first.at === null) return [];
    let day = done.day ? indianDay(startOf(done.day) + DAY) : indianDay(first.at!);
    const runs: MatchingRun[] = [];
    while (startOf(day) + DAY + OVERLAP <= this.now()) {
      const run = await this.match(day);
      runs.push(run);
      // A day is never skipped, so nothing goes unchecked because the bank was down.
      if (run.result === 'failed') break;
      day = indianDay(startOf(day) + DAY);
    }
    return runs;
  }

  open(): Difference[] {
    return this.db
      .prepare('SELECT * FROM differences WHERE resolved_at IS NULL ORDER BY id')
      .all() as unknown as Difference[];
  }

  /** Closes a difference with a name and a reason. It stays on record. */
  resolve(id: number, by: string, resolution: string): void {
    const closed = this.db
      .prepare(
        'UPDATE differences SET resolved_at = ?, resolved_by = ?, resolution = ? WHERE id = ? AND resolved_at IS NULL',
      )
      .run(this.now(), by, resolution, id);
    if (closed.changes !== 1) throw new Error('No open difference with that number.');
  }

  private async match(day: string): Promise<MatchingRun> {
    const from = startOf(day);
    const records = await this.fetch(from, from + DAY + OVERLAP);
    if (!records) {
      this.finish(day, 'failed', 0, 0, 0);
      return { day, result: 'failed', bankRecords: 0, settled: 0, differences: [] };
    }
    return atomically(this.db, () => {
      const keep = this.db.prepare(
        'INSERT INTO bank_records (payment_id, kind, amount, reference, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
      );
      for (const record of records) keep.run(record.paymentId, record.kind, record.amount, record.reference, record.at);

      const found: DifferenceKind[] = [];
      let settled = 0;
      const differ = (paymentId: string, kind: DifferenceKind) => {
        const added = this.db
          .prepare(
            'INSERT INTO differences (payment_id, kind, day, found_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING',
          )
          .run(paymentId, kind, day, this.now());
        if (added.changes !== 1) return;
        found.push(kind);
        this.payments.flag(paymentId);
      };

      for (const id of new Set(records.map((record) => record.paymentId))) {
        const outcome = this.compare(id);
        if (outcome === 'settled') settled++;
        else if (outcome) differ(id, outcome);
      }
      // Entries for this day that no bank record, from this day or any before it, supports.
      const alone = this.db
        .prepare(
          `SELECT DISTINCT payment_id AS id FROM ledger_entries AS entry
           WHERE kind != 'correction' AND at >= ? AND at < ?
             AND NOT EXISTS (SELECT 1 FROM ledger_entries WHERE corrects = entry.id)
             AND NOT EXISTS (SELECT 1 FROM bank_records WHERE payment_id = entry.payment_id)`,
        )
        .all(from, from + DAY) as { id: string }[];
      for (const { id } of alone) differ(id, 'ONLY_IN_LEDGER');

      const result = found.length ? 'differences' : 'matched';
      this.finish(day, result, records.length, settled, found.length);
      return { day, result, bankRecords: records.length, settled, differences: found };
    });
  }

  /** Compares one payment with everything the bank has ever said about it. */
  private compare(id: string): DifferenceKind | 'settled' | null {
    const payment = this.payments.find(id);
    if (!payment) return 'UNKNOWN_PAYMENT';
    const records = this.db
      .prepare('SELECT kind, amount, reference FROM bank_records WHERE payment_id = ?')
      .all(id) as unknown as Pick<BankRecord, 'kind' | 'amount' | 'reference'>[];
    const paid = records.filter((record) => record.kind === 'PAID');
    const kept = paid.length - (records.length - paid.length);
    if (records.some((record) => record.amount !== payment.amount)) return 'WRONG_AMOUNT';
    if (kept > 1) return 'CHARGED_TWICE';

    // The bank's record is an answer like any other, so it can close a payment that was still open.
    const status = kept === 1 ? 'SUCCESS' : 'REVERSED';
    const updated = this.payments.learn(id, { status, bankReference: records[0]!.reference });
    if (this.ledger.taken(id) !== (kept === 1 ? payment.amount : (0 as Paise)))
      return kept === 1 ? 'ONLY_AT_BANK' : 'ONLY_IN_LEDGER';
    const known = payment.bank_reference;
    if (known && paid.length && !paid.some((record) => record.reference === known)) return 'WRONG_REFERENCE';
    return updated.status === payment.status ? null : 'settled';
  }

  /** Null when the bank did not answer. That is a failed run, never an empty day. */
  private async fetch(from: number, to: number): Promise<readonly BankRecord[] | null> {
    try {
      return await this.gateway.records(from, to, AbortSignal.timeout(this.deadline));
    } catch {
      return null;
    }
  }

  private finish(day: string, result: MatchingRun['result'], records: number, settled: number, differences: number) {
    this.db
      .prepare(
        'INSERT INTO matching_runs (day, result, bank_records, settled, differences, at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(day, result, records, settled, differences, this.now());
  }
}
