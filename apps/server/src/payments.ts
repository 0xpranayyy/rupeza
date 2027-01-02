import { randomUUID } from 'node:crypto';
import {
  canTransition,
  cleanText,
  COUNTS_TOWARDS_LIMIT,
  DAILY,
  isInFlight,
  isSettled,
  LIMIT_WINDOW,
  limitReached,
  MAX_PAYMENT,
  MIN_PAYMENT,
  normalizeVpa,
  USES,
  type Allowance,
  type LimitedUse,
  type Paise,
  type PaymentStatus,
  type Spend,
} from '@rupeza/core';
import { atomically, type Db } from './db';
import { ApiError } from './errors';
import type { GatewayReply, PspGateway } from './gateway';
import type { Ledger } from './ledger';

const DUPLICATE_WINDOW = 2 * 60_000;
const INTENT_LIFETIME = 10 * 60_000;
/** How long someone may take over their PIN before we ask the bank what happened. */
const PIN_WAIT = 5 * 60_000;
/**
 * NPCI's reported limits on asking about one payment. Seen in news reports only, so the sponsor bank
 * must confirm them: docs/COMPLIANCE.md. Answers the bank sends by itself do not count.
 */
export const STATUS_CHECKS = { max: 3, gap: 90_000 };
/** A sandbox isn't under NPCI's limits, and someone is moving the payment by hand on its dashboard. */
export const SANDBOX_CHECKS: typeof STATUS_CHECKS = { max: 400, gap: 4_000 };

export interface PaymentRow {
  id: string;
  user_id: string;
  idempotency_key: string;
  fingerprint: string;
  payee_vpa: string;
  payee_name: string;
  amount: Paise;
  account_id: string;
  note: string | null;
  attempt: string | null;
  status: PaymentStatus;
  reason: string | null;
  bank_reference: string | null;
  created_at: number;
  updated_at: number;
  checks: number;
  next_check_at: number | null;
  needs_attention: number;
}

export interface CreatePayment {
  payeeVpa: string;
  amount: number;
  accountId: string;
  note?: string;
  allowDuplicate?: boolean;
}

type Source = 'client' | 'gateway' | 'webhook' | 'reconciler' | 'matching';

export class PaymentService {
  constructor(
    private readonly db: Db,
    private readonly gateway: PspGateway,
    private readonly now: () => number,
    private readonly gatewayTimeout: number,
    private readonly ledger: Ledger,
    private readonly checks = STATUS_CHECKS,
  ) {}

  /** Creates an intent. Nothing is sent to the gateway until `authorize`. */
  async create(userId: string, key: string, input: CreatePayment): Promise<{ payment: PaymentRow; replayed: boolean }> {
    const vpa = normalizeVpa(input.payeeVpa);
    const note = cleanText(input.note, 80) ?? null;
    const fingerprint = JSON.stringify([vpa, input.amount, input.accountId, note]);
    const replay = this.findReplay(userId, key, fingerprint);
    if (replay) return { payment: replay, replayed: true };

    if (input.amount < MIN_PAYMENT) throw new ApiError(422, 'INVALID_AMOUNT', 'The smallest payment is ₹1.');
    if (input.amount > MAX_PAYMENT) throw new ApiError(422, 'LIMIT_EXCEEDED', 'One payment can be at most ₹1,00,000.');
    const payee = await this.gateway.resolvePayee(vpa);
    if (!payee) throw new ApiError(404, 'VPA_NOT_FOUND', 'No test account uses that UPI ID.');

    return atomically(this.db, () => {
      // Look again: the same key may have landed while the payee was being resolved.
      const raced = this.findReplay(userId, key, fingerprint);
      if (raced) return { payment: raced, replayed: true };
      const now = this.now();
      if (!input.allowDuplicate) {
        const twin = this.db
          .prepare(
            `SELECT id FROM payments WHERE user_id = ? AND payee_vpa = ? AND amount = ? AND created_at > ?
             AND status IN ('AWAITING_PIN', 'PENDING', 'SUCCESS') LIMIT 1`,
          )
          .get(userId, vpa, input.amount, now - DUPLICATE_WINDOW);
        if (twin) throw new ApiError(409, 'DUPLICATE_SUSPECTED', 'You just paid this person the same amount.');
      }
      this.withinLimits(userId, input.amount);
      const id = randomUUID();
      this.db
        .prepare(
          `INSERT INTO payments (id, user_id, idempotency_key, fingerprint, payee_vpa, payee_name, amount, account_id, note, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'CREATED', ?, ?)`,
        )
        .run(id, userId, key, fingerprint, vpa, payee.name, input.amount, input.accountId, note, now, now);
      this.record(id, 'CREATED', 'client', now);
      return { payment: this.row(id)!, replayed: false };
    });
  }

  async authorize(userId: string, id: string): Promise<PaymentRow> {
    const payment = this.owned(userId, id);
    const now = this.now();
    if (payment.status === 'CREATED' && now - payment.created_at > INTENT_LIFETIME)
      return this.apply(id, { status: 'FAILED', reason: 'EXPIRED' }, 'client');

    // PENDING is written before the gateway hears anything, so a crash here leaves a
    // payment for the reconciler and never one that looks unsent. Only one caller wins.
    if (!this.start(payment, 'PENDING', now + this.checks.gap)) return this.row(id)!;

    const reply = await this.ask((signal) =>
      this.gateway.submit({ id, payeeVpa: payment.payee_vpa, amount: payment.amount }, signal),
    );
    return reply ? this.apply(id, reply, 'gateway') : this.row(id)!;
  }

  /**
   * Records that the bank's PIN screen is about to open. The app may open it only if this succeeds, so
   * no payment can leave a phone without a trace here. `attempt` lets one phone repeat a lost request;
   * any other attempt is refused, because the first may already have paid.
   */
  begin(userId: string, id: string, attempt: string): PaymentRow {
    const payment = this.owned(userId, id);
    const now = this.now();
    if (payment.status === 'AWAITING_PIN' && payment.attempt === attempt) return payment;
    if (payment.status === 'CREATED' && now - payment.created_at > INTENT_LIFETIME)
      return this.apply(id, { status: 'FAILED', reason: 'EXPIRED' }, 'client');
    if (!this.start(payment, 'AWAITING_PIN', now + PIN_WAIT, attempt))
      throw new ApiError(409, 'ALREADY_STARTED', 'This payment has already been started. Check its status.');
    return this.row(id)!;
  }

  allowance(userId: string): Allowance {
    const asOf = this.now();
    const recent = this.db
      .prepare(
        `SELECT amount, created_at AS at FROM payments WHERE user_id = ? AND created_at > ?
         AND status IN (${COUNTS_TOWARDS_LIMIT.map(() => '?').join(', ')})`,
      )
      .all(userId, asOf - LIMIT_WINDOW, ...COUNTS_TOWARDS_LIMIT) as unknown as Spend[];
    return { asOf, amount: DAILY.amount, payments: DAILY.payments, recent: recent.map((spend) => ({ ...spend })) };
  }

  /** Counts one balance check or account lookup, or refuses it. The bank's SDK does the asking, so the app comes here first. */
  use(userId: string, kind: LimitedUse) {
    atomically(this.db, () => {
      const now = this.now();
      this.db.prepare('DELETE FROM limited_uses WHERE user_id = ? AND at <= ?').run(userId, now - LIMIT_WINDOW);
      const { n } = this.db
        .prepare('SELECT count(*) AS n FROM limited_uses WHERE user_id = ? AND kind = ?')
        .get(userId, kind) as { n: number };
      if (n >= USES[kind].max)
        throw new ApiError(429, USES[kind].error, 'The most allowed in 24 hours has been reached.');
      this.db.prepare('INSERT INTO limited_uses (user_id, kind, at) VALUES (?, ?, ?)').run(userId, kind, now);
    });
  }

  /** Counted for the person, not the account: the account is only what the phone tells us. */
  private withinLimits(userId: string, amount: number) {
    const over = limitReached(this.allowance(userId), amount);
    if (over === 'DAILY_COUNT') throw new ApiError(422, over, `You can make ${DAILY.payments} payments in 24 hours.`);
    if (over) throw new ApiError(422, over, 'That is more than you can send in 24 hours.');
  }

  get(userId: string, id: string): PaymentRow {
    return this.owned(userId, id);
  }

  /** Asks the gateway while the outcome is open, as often as the limits allow. Otherwise answers from the record. */
  async refresh(userId: string, id: string): Promise<PaymentRow> {
    this.owned(userId, id);
    return this.check(id, 'gateway');
  }

  list(userId: string, limit: number, cursor?: string): { items: PaymentRow[]; nextCursor?: string } {
    const after = cursor ? this.owned(userId, cursor) : undefined;
    const rows = this.db
      .prepare(
        `SELECT * FROM payments WHERE user_id = ? AND status != 'CREATED'
         AND (? IS NULL OR (created_at, id) < (?, ?)) ORDER BY created_at DESC, id DESC LIMIT ?`,
      )
      .all(
        userId,
        after?.id ?? null,
        after?.created_at ?? null,
        after?.id ?? null,
        limit + 1,
      ) as unknown as PaymentRow[];
    const items = rows.slice(0, limit);
    return { items, nextCursor: rows.length > limit ? items.at(-1)?.id : undefined };
  }

  /**
   * A webhook is a reason to look, not an answer: even one with a valid
   * signature only triggers a status check against the gateway.
   */
  async handleWebhook(eventId: string, paymentId: string): Promise<'processed' | 'duplicate' | 'unknown'> {
    const payment = this.row(paymentId);
    if (!payment) return 'unknown';
    const seen = this.db.prepare('SELECT 1 FROM webhook_events WHERE id = ?').get(eventId);
    if (seen) return 'duplicate';
    // Whatever we believed, the bank has something to say about this payment.
    const reply = await this.ask((signal) => this.gateway.status(paymentId, signal));
    if (!reply) throw new ApiError(503, 'GATEWAY_UNAVAILABLE', 'Status is unavailable. Redeliver later.', true);
    this.apply(paymentId, reply, 'webhook');
    // Recorded last, so a failed check is retried when the sender redelivers.
    this.db
      .prepare('INSERT INTO webhook_events (id, payment_id, received_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .run(eventId, paymentId, this.now());
    return 'processed';
  }

  /** Settles payments nobody is watching. Safe to run on any schedule. */
  async reconcile(batch = 50): Promise<{ checked: number; settled: number; expired: number }> {
    const now = this.now();
    const stale = this.db
      .prepare("SELECT id FROM payments WHERE status = 'CREATED' AND created_at < ? LIMIT ?")
      .all(now - INTENT_LIFETIME, batch) as { id: string }[];
    for (const { id } of stale) this.apply(id, { status: 'FAILED', reason: 'EXPIRED' }, 'reconciler');
    const due = this.db
      .prepare(
        "SELECT id FROM payments WHERE status IN ('AWAITING_PIN', 'PENDING') AND next_check_at <= ? ORDER BY next_check_at LIMIT ?",
      )
      .all(now, batch) as { id: string }[];
    let settled = 0;
    for (const { id } of due) if (isSettled((await this.check(id, 'reconciler')).status)) settled++;
    return { checked: due.length, settled, expired: stale.length };
  }

  private async check(id: string, source: Source): Promise<PaymentRow> {
    const now = this.now();
    // Asking about a payment whose PIN screen was open means that screen has closed, or never will.
    this.move(id, 'AWAITING_PIN', 'PENDING', now);
    // Counted before asking, so parallel requests cannot share one check or exceed the limit.
    const allowed = this.db
      .prepare(
        `UPDATE payments SET checks = checks + 1, next_check_at = CASE WHEN checks + 1 < ? THEN ? END
         WHERE id = ? AND status = 'PENDING' AND checks < ? AND next_check_at <= ?`,
      )
      .run(this.checks.max, now + this.checks.gap, id, this.checks.max, now);
    if (allowed.changes !== 1) return this.row(id)!;
    const reply = await this.ask((signal) => this.gateway.status(id, signal));
    const updated = reply ? this.apply(id, reply, source) : this.row(id)!;
    // Out of checks and still open: from here it waits for the bank's own message, and a person looks at it.
    if (updated.status === 'PENDING' && updated.checks >= this.checks.max) this.flag(id);
    return this.row(id)!;
  }

  /**
   * Lets a payment go ahead. Checks the limits again in the same transaction, because several payments
   * can be made while there is room and then approved together.
   */
  private start(payment: PaymentRow, to: PaymentStatus, nextCheck: number, attempt?: string): boolean {
    return atomically(this.db, () => {
      if (this.row(payment.id)!.status !== 'CREATED') return false;
      this.withinLimits(payment.user_id, payment.amount);
      return this.moveWithin(payment.id, 'CREATED', to, nextCheck, attempt);
    });
  }

  /** Changes status and writes history together, or does neither. Only one caller can win a move. */
  private move(id: string, from: PaymentStatus, to: PaymentStatus, nextCheck: number): boolean {
    return atomically(this.db, () => this.moveWithin(id, from, to, nextCheck));
  }

  private moveWithin(id: string, from: PaymentStatus, to: PaymentStatus, nextCheck: number, attempt?: string): boolean {
    const now = this.now();
    const moved = this.db
      .prepare(
        `UPDATE payments SET status = ?, updated_at = ?, next_check_at = ?, attempt = coalesce(?, attempt)
           WHERE id = ? AND status = ?`,
      )
      .run(to, now, nextCheck, attempt ?? null, id, from);
    if (moved.changes === 1) this.record(id, to, 'client', now);
    return moved.changes === 1;
  }

  /** Marks a payment for a person to look at. */
  flag(id: string) {
    this.db.prepare('UPDATE payments SET needs_attention = 1 WHERE id = ?').run(id);
  }

  /** Resolves to null when the gateway fails or misses its deadline: the outcome is then unknown. */
  private async ask(call: (signal: AbortSignal) => Promise<GatewayReply>): Promise<GatewayReply | null> {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve(null);
      }, this.gatewayTimeout);
    });
    try {
      return await Promise.race([call(controller.signal).catch(() => null), deadline]);
    } finally {
      clearTimeout(timer);
    }
  }

  private apply(id: string, reply: GatewayReply, source: Source): PaymentRow {
    return atomically(this.db, () => this.applyWithin(id, reply, source));
  }

  /** For daily matching, which already holds the transaction. */
  learn(id: string, reply: GatewayReply): PaymentRow {
    return this.applyWithin(id, reply, 'matching');
  }

  find(id: string): PaymentRow | undefined {
    return this.row(id);
  }

  private applyWithin(id: string, reply: GatewayReply, source: Source): PaymentRow {
    const current = this.row(id)!;
    if (!canTransition(current.status, reply.status)) {
      // The bank contradicts a closed payment. Never rewrite it quietly, and never ignore it.
      if (!isInFlight(reply.status) && reply.status !== current.status && current.status !== 'REVERSED') this.flag(id);
      return this.row(id)!;
    }
    const now = this.now();
    this.db
      .prepare(
        'UPDATE payments SET status = ?, reason = ?, bank_reference = coalesce(bank_reference, ?), updated_at = ?, next_check_at = NULL WHERE id = ?',
      )
      .run(reply.status, reply.reason ?? null, reply.bankReference ?? null, now, id);
    this.record(id, reply.status, source, now);
    this.ledger.settle(current, reply.status);
    return this.row(id)!;
  }

  private findReplay(userId: string, key: string, fingerprint: string): PaymentRow | undefined {
    const row = this.db
      .prepare('SELECT * FROM payments WHERE user_id = ? AND idempotency_key = ?')
      .get(userId, key) as unknown as PaymentRow | undefined;
    if (row && row.fingerprint !== fingerprint)
      throw new ApiError(422, 'IDEMPOTENCY_CONFLICT', 'That idempotency key belongs to a different payment.');
    return row;
  }

  private row(id: string) {
    return this.db.prepare('SELECT * FROM payments WHERE id = ?').get(id) as unknown as PaymentRow | undefined;
  }

  private owned(userId: string, id: string): PaymentRow {
    const row = this.row(id);
    // Someone else's payment and a missing one look the same from outside.
    if (!row || row.user_id !== userId) throw new ApiError(404, 'PAYMENT_NOT_FOUND', 'No such payment.');
    return row;
  }

  private record(id: string, status: PaymentStatus, source: Source, at: number) {
    this.db
      .prepare('INSERT INTO payment_events (payment_id, status, source, at) VALUES (?, ?, ?, ?)')
      .run(id, status, source, at);
  }

  events(id: string) {
    return this.db.prepare('SELECT status, at FROM payment_events WHERE payment_id = ? ORDER BY rowid').all(id) as {
      status: PaymentStatus;
      at: number;
    }[];
  }
}
