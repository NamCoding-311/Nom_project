import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import type { User, UserRole } from './types';
import { getDb } from './db';
import { decryptUserRow } from './crypto-pii';

const SESSION_COOKIE = 'nom_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours tighter session for Admin

export function getSigningSecret(): string {
  if (process.env.NOM_AUTH_SECRET && process.env.NOM_AUTH_SECRET.trim().length >= 32) {
    return process.env.NOM_AUTH_SECRET.trim();
  }

  const db = getDb();
  const row = db
    .prepare("SELECT value FROM shop_settings WHERE key = 'internal_auth_secret'")
    .get() as { value: string } | undefined;

  if (row?.value && row.value.length >= 64) {
    return row.value;
  }

  const generated = randomBytes(32).toString('hex');
  db.prepare(
    "INSERT INTO shop_settings (key, value) VALUES ('internal_auth_secret', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(generated);
  return generated;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const keyBuffer = Buffer.from(key, 'hex');
  const derivedKey = scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedKey.length) return false;
  return timingSafeEqual(keyBuffer, derivedKey);
}

interface SessionPayload {
  jti: string;
  uid: number;
  role: UserRole;
  exp: number;
}

export function signToken(payload: SessionPayload): string {
  const secret = getSigningSecret();
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token: string): SessionPayload | null {
  try {
    const [data, sig] = token.split('.');
    if (!data || !sig) return null;
    const secret = getSigningSecret();
    const expectedSig = createHmac('sha256', secret).update(data).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8')) as SessionPayload;
    if (!payload.jti || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function createSessionCookie(
  uid: number,
  role: UserRole,
  ip = ''
): Promise<void> {
  const ttlMs = role === 'admin' ? ADMIN_SESSION_TTL_MS : SESSION_TTL_MS;
  const exp = Date.now() + ttlMs;
  const jti = randomBytes(18).toString('base64url');

  const db = getDb();
  // Clean up expired sessions periodically
  db.prepare('DELETE FROM user_sessions WHERE expires_at < ?').run(Date.now());
  db.prepare(
    'INSERT INTO user_sessions (jti, user_id, role, ip, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).run(jti, uid, role, ip, exp);

  const token = signToken({ jti, uid, role, exp });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: Math.floor(ttlMs / 1000),
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    const payload = verifyToken(token);
    if (payload?.jti) {
      try {
        const db = getDb();
        db.prepare('DELETE FROM user_sessions WHERE jti = ?').run(payload.jti);
      } catch {
        // ignore db error on logout
      }
    }
  }
  cookieStore.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<User | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const payload = verifyToken(token);
    if (!payload) return null;

    const db = getDb();
    // Verify server-side session record has not been revoked
    const activeSession = db
      .prepare('SELECT jti FROM user_sessions WHERE jti = ? AND expires_at > ?')
      .get(payload.jti, Date.now());
    if (!activeSession) return null;

    const row = db
      .prepare(
        'SELECT id, name, email, phone, address, role, created_at FROM users WHERE id = ?'
      )
      .get(payload.uid) as User | undefined;

    return row ? decryptUserRow(row) : null;
  } catch {
    return null;
  }
}

export async function requireAdmin(): Promise<User> {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') {
    throw new Error('FORBIDDEN_ADMIN');
  }
  return user;
}
