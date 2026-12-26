import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { TEST_CODE, TEST_IDENTITIES } from '@rupeza/core';
import { atomically, type Db } from './db';
import { ApiError } from './errors';

const MINUTE = 60_000;
const ACCESS_LIFETIME = 15 * MINUTE;
const REFRESH_LIFETIME = 30 * 24 * 60 * MINUTE;
const CODE_LIFETIME = 5 * MINUTE;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_WINDOW = 5;

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export interface User {
  id: string;
  phone: string;
  name: string;
}

interface SessionRow {
  id: string;
  user_id: string;
  refresh_expires_at: number;
  revoked: number;
}

export class AuthService {
  constructor(
    private readonly db: Db,
    private readonly now: () => number,
  ) {}

  requestCode(phone: string) {
    const identity = TEST_IDENTITIES.find((entry) => entry.phone === phone);
    if (!identity) throw new ApiError(422, 'INVALID_PHONE', 'Only the published test numbers work in simulation.');
    const now = this.now();
    const recent = this.db
      .prepare('SELECT count(*) AS n FROM challenges WHERE phone = ? AND created_at > ?')
      .get(phone, now - 10 * MINUTE) as { n: number };
    if (recent.n >= MAX_CODES_PER_WINDOW)
      throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Too many codes requested. Try again in ten minutes.');
    const id = randomUUID();
    this.db
      .prepare('INSERT INTO challenges (id, phone, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, phone, hash(TEST_CODE), now, now + CODE_LIFETIME);
    return { challengeId: id, simulatedCode: TEST_CODE };
  }

  verifyCode(challengeId: string, code: string) {
    const now = this.now();
    // Count the attempt before comparing, so parallel guesses cannot share one.
    const spent = this.db
      .prepare('UPDATE challenges SET attempts = attempts + 1 WHERE id = ? AND used = 0 AND expires_at > ?')
      .run(challengeId, now);
    if (spent.changes !== 1) throw new ApiError(410, 'CODE_EXPIRED', 'That code has expired. Request a new one.');
    const challenge = this.db
      .prepare('SELECT phone, code_hash, attempts FROM challenges WHERE id = ?')
      .get(challengeId) as { phone: string; code_hash: string; attempts: number };
    if (challenge.attempts > MAX_ATTEMPTS)
      throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong codes. Request a new one.');
    if (!same(hash(code), challenge.code_hash)) throw new ApiError(401, 'INVALID_CODE', 'That code is not right.');

    return atomically(this.db, () => {
      this.db.prepare('UPDATE challenges SET used = 1 WHERE id = ?').run(challengeId);
      const identity = TEST_IDENTITIES.find((entry) => entry.phone === challenge.phone)!;
      this.db
        .prepare('INSERT INTO users (id, phone, name) VALUES (?, ?, ?) ON CONFLICT (phone) DO NOTHING')
        .run(randomUUID(), identity.phone, identity.name);
      const user = this.db
        .prepare('SELECT id, phone, name FROM users WHERE phone = ?')
        .get(identity.phone) as unknown as User;
      const session = { id: randomUUID(), access: token(), refresh: token() };
      this.db
        .prepare(
          'INSERT INTO sessions (id, user_id, access_hash, access_expires_at, refresh_hash, refresh_expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(
          session.id,
          user.id,
          hash(session.access),
          now + ACCESS_LIFETIME,
          hash(session.refresh),
          now + REFRESH_LIFETIME,
        );
      return {
        accessToken: session.access,
        refreshToken: session.refresh,
        expiresAt: now + ACCESS_LIFETIME,
        user: { name: user.name, phone: user.phone },
      };
    });
  }

  refresh(refreshToken: string) {
    const presented = hash(refreshToken);
    const now = this.now();
    // A token that was already rotated away means two holders exist: end the session for both.
    const reused = this.db.prepare('UPDATE sessions SET revoked = 1 WHERE previous_refresh_hash = ?').run(presented);
    const row = this.db
      .prepare('SELECT id, user_id, refresh_expires_at, revoked FROM sessions WHERE refresh_hash = ?')
      .get(presented) as SessionRow | undefined;
    if (reused.changes > 0 || !row || row.revoked || row.refresh_expires_at <= now)
      throw new ApiError(401, 'SESSION_EXPIRED', 'Sign in again.');
    const access = token();
    const next = token();
    this.db
      .prepare(
        'UPDATE sessions SET access_hash = ?, access_expires_at = ?, refresh_hash = ?, previous_refresh_hash = ? WHERE id = ?',
      )
      .run(hash(access), now + ACCESS_LIFETIME, hash(next), presented, row.id);
    return { accessToken: access, refreshToken: next, expiresAt: now + ACCESS_LIFETIME };
  }

  authenticate(header: string | undefined): User & { sessionId: string } {
    const match = /^Bearer ([\w-]{20,})$/.exec(header ?? '');
    const row =
      match &&
      (this.db
        .prepare(
          `SELECT u.id, u.phone, u.name, s.id AS sessionId FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.access_hash = ? AND s.revoked = 0 AND s.access_expires_at > ?`,
        )
        .get(hash(match[1]!), this.now()) as (User & { sessionId: string }) | undefined);
    if (!row) throw new ApiError(401, 'SESSION_EXPIRED', 'Sign in again.');
    return row;
  }

  signOut(sessionId: string) {
    this.db.prepare('UPDATE sessions SET revoked = 1 WHERE id = ?').run(sessionId);
  }
}
