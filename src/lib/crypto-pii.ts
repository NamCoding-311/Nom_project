import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { existsSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ENC_PREFIX = 'enc:v1:';
let cachedMasterKey: Buffer | null = null;

/**
 * Loads or initializes a 256-bit AES master key stored OUTSIDE data/nom.sqlite
 * (in process.env.NOM_DATA_ENCRYPTION_KEY or .env.local).
 * Even if an attacker steals data/nom.sqlite, all encrypted PII & API tokens remain unreadable.
 */
function getMasterKey(): Buffer {
  if (cachedMasterKey) return cachedMasterKey;

  const envVal = (process.env.NOM_DATA_ENCRYPTION_KEY || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(envVal)) {
    cachedMasterKey = Buffer.from(envVal, 'hex');
    return cachedMasterKey;
  }

  const envFilePath = join(process.cwd(), '.env.local');
  if (existsSync(envFilePath)) {
    try {
      const content = readFileSync(envFilePath, 'utf-8');
      const match = content.match(/^NOM_DATA_ENCRYPTION_KEY=([0-9a-fA-F]{64})\s*$/m);
      if (match?.[1]) {
        process.env.NOM_DATA_ENCRYPTION_KEY = match[1];
        cachedMasterKey = Buffer.from(match[1], 'hex');
        return cachedMasterKey;
      }
    } catch {
      // fallback below
    }
  }

  const generatedHex = randomBytes(32).toString('hex');
  process.env.NOM_DATA_ENCRYPTION_KEY = generatedHex;
  try {
    const line = `\n# Khóa mã hóa AES-256-GCM chống lộ dữ liệu SQLite (Tuyệt đối không chia sẻ)\nNOM_DATA_ENCRYPTION_KEY=${generatedHex}\n`;
    if (existsSync(envFilePath)) {
      appendFileSync(envFilePath, line, { encoding: 'utf-8' });
    } else {
      writeFileSync(envFilePath, line.trimStart(), { encoding: 'utf-8', mode: 0o600 });
    }
  } catch (err) {
    console.warn('Could not persist NOM_DATA_ENCRYPTION_KEY to .env.local:', err);
  }

  cachedMasterKey = Buffer.from(generatedHex, 'hex');
  return cachedMasterKey;
}

export function isEncryptedField(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

/**
 * Encrypts sensitive string with AES-256-GCM (authenticated encryption).
 * Idempotent: already-encrypted values are returned unchanged.
 */
export function encryptField(plain: string | null | undefined): string {
  const str = String(plain ?? '');
  if (!str) return '';
  if (isEncryptedField(str)) return str;

  const key = getMasterKey();
  const iv = randomBytes(12); // 96-bit recommended GCM IV
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf-8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENC_PREFIX}${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

/**
 * Decrypts AES-256-GCM ciphertext back to plaintext.
 * Gracefully passes through unencrypted legacy values prior to migration.
 */
export function decryptField(stored: string | null | undefined): string {
  const str = String(stored ?? '');
  if (!str) return '';
  if (!isEncryptedField(str)) return str;

  try {
    const payload = str.slice(ENC_PREFIX.length);
    const [ivB64, tagB64, ctB64] = payload.split('.');
    if (!ivB64 || !tagB64 || !ctB64) return '';

    const key = getMasterKey();
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(ctB64, 'base64url');

    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf-8');
  } catch {
    return '[Dữ liệu đã mã hóa bảo vệ]';
  }
}

/**
 * Deterministic HMAC-SHA256 blind index for unique phone number checks
 * without exposing plaintext phone numbers in SQLite indexes.
 */
export function hashPhoneBlindIndex(normalizedPhone: string | null | undefined): string {
  const clean = String(normalizedPhone ?? '').trim();
  if (!clean) return '';
  const key = getMasterKey();
  return createHmac('sha256', key).update(`nom-phone-v1:${clean}`).digest('hex');
}

export function constantTimeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a || ''), 'utf-8');
  const bufB = Buffer.from(String(b || ''), 'utf-8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function maskSecretValue(secret: string | null | undefined): string {
  const s = String(secret ?? '').trim();
  if (!s) return '';
  if (s.length <= 6) return '••••••••';
  return `••••••••••••${s.slice(-4)}`;
}

export function isMaskedSecretInput(input: string | null | undefined): boolean {
  return typeof input === 'string' && input.includes('••••');
}

export function decryptUserRow<
  T extends { phone?: string; address?: string; phone_hash?: string }
>(row: T): Omit<T, 'phone_hash'> {
  const copy = { ...row };
  if ('phone' in copy) {
    copy.phone = decryptField(copy.phone);
  }
  if ('address' in copy) {
    copy.address = decryptField(copy.address);
  }
  delete copy.phone_hash;
  return copy;
}

export function decryptOrderRow<
  T extends { customer_phone?: string; customer_address?: string; note?: string }
>(row: T): T {
  return {
    ...row,
    customer_phone: decryptField(row.customer_phone),
    customer_address: decryptField(row.customer_address),
    note: decryptField(row.note),
  };
}
