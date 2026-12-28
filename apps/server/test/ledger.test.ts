import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { openDb } from '../src/db';
import { SimulatedGateway, type BankRecord } from '../src/gateway';
import { indianDay } from '../src/matching';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** 10 am in India on 15 January. */
const MORNING = Date.parse('2026-01-15T10:00:00+05:30');
const BOTH = { reason: 'Bank confirmed by phone', madeBy: 'asha', approvedBy: 'vikram' };

describe('the ledger and daily matching', () => {
  let time: number;
  let db: ReturnType<typeof openDb>;
  let gateway: SimulatedGateway;
  let built: ReturnType<typeof buildApp>;
  /** Changes what the bank's file says. */
  let rewrite: (records: readonly BankRecord[]) => readonly BankRecord[];

  beforeEach(() => {
    time = MORNING;
    rewrite = (records) => records;
    db = openDb(':memory:');
    db.prepare("INSERT INTO users VALUES ('u1', '5550000001', 'Aarohi')").run();
    gateway = new SimulatedGateway(() => time);
    const honest = gateway.records.bind(gateway);
    gateway.records = async (from, to) => rewrite(await honest(from, to));
    built = buildApp({ db, gateway, webhookSecret: 'x'.repeat(32), now: () => time, gatewayTimeout: 20 });
  });

  const pay = async (payee: string, amount = 250_00) => {
    const input = { payeeVpa: `${payee}@rupezatest`, amount, accountId: 'acc-1', allowDuplicate: true };
    const { payment } = await built.payments.create('u1', randomUUID(), input);
    return built.payments.authorize('u1', payment.id);
  };
  const nextDay = () => {
    time = Date.parse(`${indianDay(time)}T00:00:00+05:30`) + DAY + 2 * HOUR;
    return built.matching.catchUp();
  };
  const moves = (id: string) => built.ledger.entries(id).map((e) => [e.kind, e.from_account, e.to_account, e.amount]);
  const PAYER = 'payer:u1:acc-1';

  it('writes one movement for a paid payment and none for a failed or open one', async () => {
    const paid = await pay('tara');
    expect(moves(paid.id)).toEqual([['payment', PAYER, 'payee:tara@rupezatest', 250_00]]);
    expect(built.ledger.taken(paid.id)).toBe(250_00);
    for (const payee of ['copper.kettle', 'paper.lantern', 'nightowl.meds'])
      expect(moves((await pay(payee)).id)).toEqual([]);
  });

  it('shows money that left and came back as two movements', async () => {
    const { id } = await pay('bluebird.cabs');
    expect(moves(id)).toEqual([]);
    built.payments.learn(id, { status: 'REVERSED' });
    expect(moves(id)).toEqual([
      ['payment', PAYER, 'transit', 250_00],
      ['refund', 'transit', PAYER, 250_00],
    ]);
    const later = await pay('tara');
    built.payments.learn(later.id, { status: 'REVERSED' });
    expect(moves(later.id)[1]).toEqual(['refund', 'payee:tara@rupezatest', PAYER, 250_00]);
    expect(built.ledger.taken(later.id)).toBe(0);
  });

  it('writes nothing twice when the bank repeats itself or answers out of order', async () => {
    const { id } = await pay('tara');
    for (const status of ['SUCCESS', 'PENDING', 'REVERSED', 'SUCCESS', 'REVERSED'] as const)
      built.payments.learn(id, { status });
    expect(moves(id).map(([kind]) => kind)).toEqual(['payment', 'refund']);
  });

  it('cannot be changed, deleted or replaced, even in the database', async () => {
    const { id } = await pay('tara');
    await nextDay();
    for (const sql of [
      'UPDATE ledger_entries SET amount = 1',
      'DELETE FROM ledger_entries',
      'INSERT OR REPLACE INTO ledger_entries SELECT id, payment_id, kind, from_account, to_account, 1, corrects, reason, made_by, approved_by, at FROM ledger_entries',
      'UPDATE bank_records SET amount = 1',
      'DELETE FROM bank_records',
      'DELETE FROM matching_runs',
      'UPDATE payments SET amount = 1',
      "UPDATE payments SET payee_vpa = 'someone@else'",
    ])
      expect(() => db.exec(sql), sql).toThrow(/cannot be (changed|deleted)/);
    expect(built.ledger.taken(id)).toBe(250_00);
  });

  it('corrects with a new entry, a reason and two people', async () => {
    const { id } = await pay('tara');
    const [entry] = built.ledger.entries(id);
    expect(() => built.ledger.cancel(entry!.id, { ...BOTH, approvedBy: 'asha' })).toThrow();
    expect(() => built.ledger.cancel(entry!.id, { ...BOTH, reason: ' ' })).toThrow();
    built.ledger.cancel(entry!.id, BOTH);
    expect(built.ledger.taken(id)).toBe(0);
    expect(built.ledger.entries(id)).toHaveLength(2);
    expect(() => built.ledger.cancel(entry!.id, BOTH)).toThrow();
  });

  it('keeps status and ledger together: if one cannot be written, neither is', async () => {
    const { id } = await pay('nightowl.meds');
    db.exec("CREATE TRIGGER broken BEFORE INSERT ON ledger_entries BEGIN SELECT RAISE(ABORT, 'disk'); END");
    rewrite = () => [{ paymentId: id, kind: 'PAID', amount: 250_00 as never, reference: 'R1', at: MORNING }];
    await expect(nextDay()).rejects.toThrow('disk');
    expect(built.payments.find(id)!.status).toBe('PENDING');
    expect(db.prepare('SELECT count(*) AS n FROM bank_records').get()).toEqual({ n: 0 });
  });

  it('matches an ordinary day and settles what was still open from the bank’s record', async () => {
    await pay('tara');
    await pay('copper.kettle');
    const slow = await pay('monsoon.books');
    const returned = await pay('bluebird.cabs');
    expect(slow.status).toBe('PENDING');
    expect(await nextDay()).toEqual([
      { day: '2026-01-15', result: 'matched', bankRecords: 4, settled: 2, differences: [] },
    ]);
    expect(built.payments.find(slow.id)!.status).toBe('SUCCESS');
    expect(built.payments.find(returned.id)!.status).toBe('REVERSED');
    expect(built.ledger.taken(slow.id)).toBe(250_00);
    expect(built.matching.open()).toEqual([]);
  });

  it('finds every kind of difference, flags it and corrects nothing by itself', async () => {
    const [gone, twice, amount, reference] = [
      await pay('tara'),
      await pay('noor'),
      await pay('ishaan'),
      await pay('devika'),
    ];
    const failed = await pay('copper.kettle');
    const stranger = randomUUID();
    rewrite = (records) => [
      ...records
        .filter((record) => record.paymentId !== gone.id)
        .map((record) => ({
          ...record,
          amount: (record.paymentId === amount.id ? 2_500_00 : record.amount) as typeof record.amount,
          reference: record.paymentId === reference.id ? 'OTHER' : record.reference,
        })),
      ...[twice.id, failed.id, stranger].map((paymentId) => ({
        paymentId,
        kind: 'PAID' as const,
        amount: 250_00 as BankRecord['amount'],
        reference: `EXTRA-${paymentId}`,
        at: MORNING,
      })),
    ];
    const before = db.prepare('SELECT count(*) AS n FROM ledger_entries').get();
    const [run] = await nextDay();
    expect(run!.result).toBe('differences');
    expect(new Map(built.matching.open().map((d) => [d.payment_id, d.kind]))).toEqual(
      new Map([
        [gone.id, 'ONLY_IN_LEDGER'],
        [twice.id, 'CHARGED_TWICE'],
        [amount.id, 'WRONG_AMOUNT'],
        [reference.id, 'WRONG_REFERENCE'],
        [failed.id, 'ONLY_AT_BANK'],
        [stranger, 'UNKNOWN_PAYMENT'],
      ]),
    );
    for (const { id } of [gone, twice, amount, reference, failed])
      expect(built.payments.find(id)!.needs_attention).toBe(1);
    expect(db.prepare('SELECT count(*) AS n FROM ledger_entries').get()).toEqual(before);

    // Put right by a person: the missing payment is added, and the difference closed with a reason.
    built.ledger.addMissing(failed.id, BOTH);
    expect(built.ledger.taken(failed.id)).toBe(250_00);
    expect(() => built.ledger.addMissing(failed.id, BOTH)).toThrow();
    const open = built.matching.open().find((d) => d.payment_id === failed.id)!;
    built.matching.resolve(open.id, 'asha', 'Added to the ledger');
    expect(() => built.matching.resolve(open.id, 'asha', 'Again')).toThrow();
    expect(built.matching.open()).toHaveLength(5);
  });

  it('never treats a silent bank as an empty day, and never skips a day', async () => {
    const { id } = await pay('tara');
    const honest = rewrite;
    rewrite = () => {
      throw new Error('bank down');
    };
    expect((await nextDay()).map((run) => run.result)).toEqual(['failed']);
    expect(built.matching.open()).toEqual([]);
    // It waits before asking again, then catches up on both days in order.
    expect(await built.matching.catchUp()).toEqual([]);
    rewrite = honest;
    expect((await nextDay()).map((run) => [run.day, run.result])).toEqual([
      ['2026-01-15', 'matched'],
      ['2026-01-16', 'matched'],
    ]);
    expect(await built.matching.catchUp()).toEqual([]);
    expect(built.ledger.taken(id)).toBe(250_00);
  });

  it('uses Indian days, and is not fooled by midnight or a refund days later', async () => {
    expect(indianDay(Date.parse('2026-01-15T18:29:59Z'))).toBe('2026-01-15');
    expect(indianDay(Date.parse('2026-01-15T18:30:00Z'))).toBe('2026-01-16');
    // Paid at 11:59 pm by our clock, and just after midnight by the bank's.
    time = Date.parse('2026-01-15T23:59:00+05:30');
    const { id } = await pay('tara');
    const honest = gateway.records;
    let returnedAt = Infinity;
    gateway.records = async (from, to) => {
      const paid = await honest(from - 2 * MINUTE, to - 2 * MINUTE);
      const back = returnedAt >= from && returnedAt < to;
      return [
        ...paid.map((record) => ({ ...record, at: record.at + 2 * MINUTE })),
        ...(back
          ? [
              {
                paymentId: id,
                kind: 'RETURNED' as const,
                amount: 250_00 as BankRecord['amount'],
                reference: 'BACK',
                at: returnedAt,
              },
            ]
          : []),
      ];
    };
    expect((await nextDay()).map((run) => run.result)).toEqual(['matched']);
    returnedAt = time + 2 * DAY;
    time += 5 * DAY;
    const runs = await built.matching.catchUp();
    expect(runs.every((run) => run.result === 'matched')).toBe(true);
    expect(runs.reduce((sum, run) => sum + run.settled, 0)).toBe(1);
    expect(built.payments.find(id)!.status).toBe('REVERSED');
    expect(built.ledger.taken(id)).toBe(0);
  });
});
