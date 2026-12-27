import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;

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
