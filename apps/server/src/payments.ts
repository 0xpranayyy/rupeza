import { randomUUID } from 'node:crypto';
import {
  canTransition,
  cleanText,
  isSettled,
  MAX_PAYMENT,
  MIN_PAYMENT,
  normalizeVpa,
  type Paise,
  type PaymentStatus,
} from '@rupeza/core';
import { atomically, type Db } from './db';
import { ApiError } from './errors';
import type { GatewayReply, PspGateway } from './gateway';

const DUPLICATE_WINDOW = 2 * 60_000;
const INTENT_LIFETIME = 10 * 60_000;
const FIRST_CHECK_DELAY = 5_000;
const MAX_CHECK_DELAY = 60 * 60_000;
const ATTENTION_AFTER_CHECKS = 12;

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

type Source = 'client' | 'gateway' | 'webhook' | 'reconciler';

export class PaymentService {
  constructor(
    private readonly db: Db,
    private readonly gateway: PspGateway,
    private readonly now: () => number,
    private readonly gatewayTimeout: number,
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
             AND status IN ('PENDING', 'SUCCESS') LIMIT 1`,
          )
          .get(userId, vpa, input.amount, now - DUPLICATE_WINDOW);
        if (twin) throw new ApiError(409, 'DUPLICATE_SUSPECTED', 'You just paid this person the same amount.');
      }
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
    const claimed = this.db
      .prepare(
        "UPDATE payments SET status = 'PENDING', updated_at = ?, next_check_at = ? WHERE id = ? AND status = 'CREATED'",
      )
      .run(now, now + FIRST_CHECK_DELAY, id);
    if (claimed.changes !== 1) return this.row(id)!;
    this.record(id, 'PENDING', 'client', now);

    const reply = await this.ask((signal) =>
      this.gateway.submit({ id, payeeVpa: payment.payee_vpa, amount: payment.amount }, signal),
    );
    return reply ? this.apply(id, reply, 'gateway') : this.row(id)!;
  }

  get(userId: string, id: string): PaymentRow {
    return this.owned(userId, id);
  }

  /** Asks the gateway whenever the outcome is still open. */
  async refresh(userId: string, id: string): Promise<PaymentRow> {
    const payment = this.owned(userId, id);
    return payment.status === 'PENDING' ? this.check(id, 'gateway') : payment;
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
    if (payment.status === 'PENDING' || payment.status === 'SUCCESS') await this.check(paymentId, 'webhook', true);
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
      .prepare("SELECT id FROM payments WHERE status = 'PENDING' AND next_check_at <= ? ORDER BY next_check_at LIMIT ?")
      .all(now, batch) as { id: string }[];
    let settled = 0;
    for (const { id } of due) if (isSettled((await this.check(id, 'reconciler')).status)) settled++;
    return { checked: due.length, settled, expired: stale.length };
  }

  private async check(id: string, source: Source, mustAnswer = false): Promise<PaymentRow> {
    const reply = await this.ask((signal) => this.gateway.status(id, signal));
    if (!reply && mustAnswer)
      throw new ApiError(503, 'GATEWAY_UNAVAILABLE', 'Status is unavailable. Redeliver later.', true);
    const updated = reply ? this.apply(id, reply, source) : this.row(id)!;
    if (updated.status !== 'PENDING') return updated;
    const checks = updated.checks + 1;
    const delay = Math.min(FIRST_CHECK_DELAY * 2 ** checks, MAX_CHECK_DELAY);
    this.db
      .prepare('UPDATE payments SET checks = ?, next_check_at = ?, needs_attention = ? WHERE id = ?')
      .run(checks, this.now() + delay, checks >= ATTENTION_AFTER_CHECKS ? 1 : 0, id);
    return this.row(id)!;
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
    return atomically(this.db, () => {
      const current = this.row(id)!;
      if (!canTransition(current.status, reply.status)) return current;
      const now = this.now();
      this.db
        .prepare(
          'UPDATE payments SET status = ?, reason = ?, bank_reference = coalesce(bank_reference, ?), updated_at = ?, next_check_at = NULL WHERE id = ?',
        )
        .run(reply.status, reply.reason ?? null, reply.bankReference ?? null, now, id);
      this.record(id, reply.status, source, now);
      return this.row(id)!;
    });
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
