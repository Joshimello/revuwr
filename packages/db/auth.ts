import { argon2, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { and, eq, lte, lt } from 'drizzle-orm';
import { DataError, db, randomToken, schema, transaction } from './records';

type Kind = typeof schema.sessions.$inferSelect.kind;
type Cookies = {
  get(name: string): string | undefined;
  set(
    name: string,
    value: string,
    options: { path: string; httpOnly: boolean; secure: boolean; sameSite: 'lax'; maxAge: number }
  ): void;
  delete(name: string, options: { path: string }): void;
};

const key = (token: string) => createHash('sha256').update(token).digest('hex');
const cookie = (kind: Kind) => 'revuwr_' + kind;
const path = '/';
const ttl = 7 * 86400;

export function readSession(cookies: Cookies, kind: Kind) {
  const token = cookies.get(cookie(kind));
  if (!token) return;
  const session = db()
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, key(token)))
    .get();
  if (session?.kind === kind && session.expires > Date.now()) return session.subject;
}

export function endSession(cookies: Cookies, kind: Kind) {
  const token = cookies.get(cookie(kind));
  if (token)
    db()
      .delete(schema.sessions)
      .where(eq(schema.sessions.id, key(token)))
      .run();
  cookies.delete(cookie(kind), { path });
}

export function startSession(cookies: Cookies, kind: Kind, subject: string, secure: boolean) {
  endSession(cookies, kind);
  const token = randomToken();
  db().delete(schema.sessions).where(lt(schema.sessions.expires, Date.now())).run();
  db()
    .insert(schema.sessions)
    .values({ id: key(token), kind, subject, expires: Date.now() + ttl * 1000 })
    .run();
  cookies.set(cookie(kind), token, { path, httpOnly: true, secure, sameSite: 'lax', maxAge: ttl });
}

export function revokeSessions(kind: Kind, subject: string) {
  db()
    .delete(schema.sessions)
    .where(and(eq(schema.sessions.kind, kind), eq(schema.sessions.subject, subject)))
    .run();
}

const deriveArgon2 = promisify(argon2);
const argon2Params = { memory: 65536, passes: 2, parallelism: 1, tagLength: 32 };
const argon2Prefix = '$argon2id$v=19$m=65536,t=2,p=1$';
const unpaddedBase64 = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '');

function derivePassword(password: string, nonce: Buffer) {
  return deriveArgon2('argon2id', { ...argon2Params, message: Buffer.from(password), nonce });
}

export async function hashPassword(password: unknown) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 1024) {
    throw new DataError(400, 'Password must be 8–1024 characters');
  }
  const salt = randomBytes(32);
  const tag = await derivePassword(password, salt);
  return argon2Prefix + unpaddedBase64(salt) + '$' + unpaddedBase64(tag);
}

export async function verifyPassword(password: unknown, hash: string | null | undefined) {
  if (typeof password !== 'string' || password.length > 1024 || !hash?.startsWith(argon2Prefix))
    return false;
  const parts = /^([A-Za-z0-9+/]{43})\$([A-Za-z0-9+/]{43})$/.exec(hash.slice(argon2Prefix.length));
  if (!parts) return false;
  const tag = await derivePassword(password, Buffer.from(parts[1], 'base64'));
  return timingSafeEqual(tag, Buffer.from(parts[2], 'base64'));
}

export function findAdmin(email: string) {
  return db()
    .select()
    .from(schema.admins)
    .where(eq(schema.admins.email, email.trim().toLowerCase()))
    .get();
}

const loginWindow = 15 * 60 * 1000;

type Limit = { id: string; limit: number };

/** Returns the seconds to wait when any key is over its limit, or 0 after counting the attempt. */
function reserveAttempt(keys: Limit[]) {
  const now = Date.now();
  const table = schema.adminLoginLimits;

  return transaction(() => {
    db().delete(table).where(lte(table.expires, now)).run();
    const attempts = keys.map((entry) => ({
      ...entry,
      row: db().select().from(table).where(eq(table.key, entry.id)).get()
    }));
    const blocked = attempts.filter(({ row, limit }) => row && row.attempts >= limit);
    if (blocked.length) {
      return Math.ceil(Math.max(...blocked.map(({ row }) => row!.expires - now)) / 1000);
    }
    for (const { id, row } of attempts) {
      if (row)
        db()
          .update(table)
          .set({ attempts: row.attempts + 1 })
          .where(eq(table.key, id))
          .run();
      else
        db()
          .insert(table)
          .values({ key: id, attempts: 1, expires: now + loginWindow })
          .run();
    }
    return 0;
  });
}

export function reserveAdminLogin(email: string, address: string) {
  return reserveAttempt([
    { id: key('account:' + email.trim().toLowerCase()), limit: 8 },
    { id: key('address:' + address), limit: 40 }
  ]);
}

export function reserveGuestLink(email: string, address: string) {
  return reserveAttempt([
    { id: key('guest-email:' + email.trim().toLowerCase()), limit: 5 },
    { id: key('guest-address:' + address), limit: 30 }
  ]);
}
