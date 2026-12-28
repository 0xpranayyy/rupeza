import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    -- Without this, INSERT OR REPLACE deletes a row without waking the triggers that forbid it.
    PRAGMA recursive_triggers = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS challenges (
      id TEXT PRIMARY KEY, phone TEXT NOT NULL, code_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE INDEX IF NOT EXISTS challenges_phone ON challenges (phone, created_at);

    -- Only hashes of tokens are stored, so a leaked database opens no session.
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id),
      access_hash TEXT NOT NULL UNIQUE, access_expires_at INTEGER NOT NULL,
      refresh_hash TEXT NOT NULL UNIQUE, refresh_expires_at INTEGER NOT NULL,
      previous_refresh_hash TEXT, revoked INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sessions_previous ON sessions (previous_refresh_hash);

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id),
      idempotency_key TEXT NOT NULL, fingerprint TEXT NOT NULL,
      payee_vpa TEXT NOT NULL, payee_name TEXT NOT NULL, amount INTEGER NOT NULL CHECK (amount > 0),
      account_id TEXT NOT NULL, note TEXT,
      status TEXT NOT NULL, reason TEXT, bank_reference TEXT,
      attempt TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      checks INTEGER NOT NULL DEFAULT 0, next_check_at INTEGER, needs_attention INTEGER NOT NULL DEFAULT 0,
      UNIQUE (user_id, idempotency_key)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS payments_user ON payments (user_id, created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS payments_due ON payments (status, next_check_at);

    CREATE TABLE IF NOT EXISTS payment_events (
      payment_id TEXT NOT NULL REFERENCES payments (id), status TEXT NOT NULL, source TEXT NOT NULL, at INTEGER NOT NULL
    ) STRICT;

    -- What happened to a payment is only ever added to.
    CREATE TRIGGER IF NOT EXISTS payment_events_fixed BEFORE UPDATE ON payment_events
      BEGIN SELECT RAISE(ABORT, 'payment history cannot be changed'); END;
    CREATE TRIGGER IF NOT EXISTS payment_events_kept BEFORE DELETE ON payment_events
      BEGIN SELECT RAISE(ABORT, 'payment history cannot be deleted'); END;
    CREATE TRIGGER IF NOT EXISTS payments_kept BEFORE DELETE ON payments
      BEGIN SELECT RAISE(ABORT, 'payments cannot be deleted'); END;

    -- Who is paid, how much and from where is settled when a payment is made.
    CREATE TRIGGER IF NOT EXISTS payments_fixed
      BEFORE UPDATE OF id, user_id, idempotency_key, fingerprint, payee_vpa, payee_name, amount, account_id, created_at ON payments
      BEGIN SELECT RAISE(ABORT, 'the terms of a payment cannot be changed'); END;

    -- Each row is one movement with both its sides, so the ledger cannot be out of balance.
    CREATE TABLE IF NOT EXISTS ledger_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT, payment_id TEXT NOT NULL REFERENCES payments (id),
      kind TEXT NOT NULL CHECK (kind IN ('payment', 'refund', 'correction')),
      from_account TEXT NOT NULL, to_account TEXT NOT NULL CHECK (to_account != from_account),
      amount INTEGER NOT NULL CHECK (amount > 0),
      corrects INTEGER UNIQUE REFERENCES ledger_entries (id),
      reason TEXT, made_by TEXT, approved_by TEXT, at INTEGER NOT NULL,
      -- A correction needs a reason and two different people.
      CHECK ((kind = 'correction') = (reason IS NOT NULL AND made_by IS NOT NULL AND approved_by IS NOT NULL)),
      CHECK (kind != 'correction' OR (length(reason) > 0 AND made_by != approved_by))
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS ledger_once ON ledger_entries (payment_id, kind) WHERE kind != 'correction';
    CREATE INDEX IF NOT EXISTS ledger_payment ON ledger_entries (payment_id);
    CREATE INDEX IF NOT EXISTS ledger_at ON ledger_entries (at);
    CREATE TRIGGER IF NOT EXISTS ledger_entries_fixed BEFORE UPDATE ON ledger_entries
      BEGIN SELECT RAISE(ABORT, 'ledger entries cannot be changed'); END;
    CREATE TRIGGER IF NOT EXISTS ledger_entries_kept BEFORE DELETE ON ledger_entries
      BEGIN SELECT RAISE(ABORT, 'ledger entries cannot be deleted'); END;

    -- What the bank's daily records said, kept as received.
    CREATE TABLE IF NOT EXISTS bank_records (
      payment_id TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('PAID', 'RETURNED')),
      amount INTEGER NOT NULL, reference TEXT NOT NULL, at INTEGER NOT NULL,
      UNIQUE (payment_id, kind, reference, amount)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS bank_records_fixed BEFORE UPDATE ON bank_records
      BEGIN SELECT RAISE(ABORT, 'bank records cannot be changed'); END;
    CREATE TRIGGER IF NOT EXISTS bank_records_kept BEFORE DELETE ON bank_records
      BEGIN SELECT RAISE(ABORT, 'bank records cannot be deleted'); END;

    CREATE TABLE IF NOT EXISTS matching_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, result TEXT NOT NULL,
      bank_records INTEGER NOT NULL, settled INTEGER NOT NULL, differences INTEGER NOT NULL, at INTEGER NOT NULL
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS matching_runs_fixed BEFORE UPDATE ON matching_runs
      BEGIN SELECT RAISE(ABORT, 'matching runs cannot be changed'); END;
    CREATE TRIGGER IF NOT EXISTS matching_runs_kept BEFORE DELETE ON matching_runs
      BEGIN SELECT RAISE(ABORT, 'matching runs cannot be deleted'); END;

    CREATE TABLE IF NOT EXISTS differences (
      id INTEGER PRIMARY KEY AUTOINCREMENT, payment_id TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL,
      found_at INTEGER NOT NULL, resolved_at INTEGER, resolved_by TEXT, resolution TEXT
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS differences_open ON differences (payment_id, kind) WHERE resolved_at IS NULL;
    CREATE TRIGGER IF NOT EXISTS differences_kept BEFORE DELETE ON differences
      BEGIN SELECT RAISE(ABORT, 'differences cannot be deleted'); END;

    -- Balance checks and account lookups in the last 24 hours. Only a count: never an account or a balance.
    CREATE TABLE IF NOT EXISTS limited_uses (
      user_id TEXT NOT NULL REFERENCES users (id), kind TEXT NOT NULL, at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS limited_uses_user ON limited_uses (user_id, kind, at);

    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY, payment_id TEXT NOT NULL, received_at INTEGER NOT NULL
    ) STRICT;
  `);
  return db;
}

/** Runs `work` atomically. node:sqlite is synchronous, so nothing interleaves inside it. */
export function atomically<T>(db: Db, work: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
