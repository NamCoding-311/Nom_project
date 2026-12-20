import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { getDb } from './db';
import { readSettingsFromDb } from '@/app/api/settings/route';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds

export function getClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return '127.0.0.1';
}

export function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const db = getDb();
  const now = Date.now();

  const row = db
    .prepare('SELECT fail_count, locked_until, updated_at FROM auth_rate_limits WHERE key = ?')
    .get(key) as { fail_count: number; locked_until: number; updated_at: number } | undefined;

  if (!row) {
    return { allowed: true, retryAfterSec: 0 };
  }

  if (row.locked_until > now) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((row.locked_until - now) / 1000),
    };
  }

  // Reset stale failure counter if older than 15 minutes
  if (now - row.updated_at > LOCKOUT_MS) {
    db.prepare('DELETE FROM auth_rate_limits WHERE key = ?').run(key);
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function recordAuthFailure(key: string): {
  locked: boolean;
  remainingAttempts: number;
  retryAfterSec: number;
} {
  const db = getDb();
  const now = Date.now();

  const row = db
    .prepare('SELECT fail_count, locked_until, updated_at FROM auth_rate_limits WHERE key = ?')
    .get(key) as { fail_count: number; locked_until: number; updated_at: number } | undefined;

  const baseCount = row && now - row.updated_at <= LOCKOUT_MS ? row.fail_count : 0;
  const nextCount = baseCount + 1;
  const lockedUntil = nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0;

  db.prepare(
    `INSERT INTO auth_rate_limits (key, fail_count, locked_until, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       fail_count = excluded.fail_count,
       locked_until = excluded.locked_until,
       updated_at = excluded.updated_at`
  ).run(key, nextCount, lockedUntil, now);

  return {
    locked: lockedUntil > 0,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - nextCount),
    retryAfterSec: lockedUntil > 0 ? Math.ceil(LOCKOUT_MS / 1000) : 0,
  };
}

export function clearRateLimit(key: string): void {
  const db = getDb();
  db.prepare('DELETE FROM auth_rate_limits WHERE key = ?').run(key);
}

function hashOtp(challengeId: string, otpCode: string): string {
  return createHash('sha256').update(`${challengeId}:${otpCode}`).digest('hex');
}

export function createAdminOtpChallenge(userId: number): {
  challengeId: string;
  otpCode: string;
  expiresInSec: number;
} {
  const db = getDb();
  const now = Date.now();

  // Clean up expired challenges
  db.prepare('DELETE FROM admin_otp_challenges WHERE expires_at < ? OR used = 1').run(now);

  const challengeId = randomBytes(24).toString('base64url');
  const otpCode = String(randomInt(100000, 1000000));
  const otpHash = hashOtp(challengeId, otpCode);
  const expiresAt = now + OTP_TTL_MS;

  db.prepare(
    `INSERT INTO admin_otp_challenges (
      challenge_id, user_id, otp_hash, attempts, used, expires_at, last_sent_at
    ) VALUES (?, ?, ?, 0, 0, ?, ?)`
  ).run(challengeId, userId, otpHash, expiresAt, now);

  return {
    challengeId,
    otpCode,
    expiresInSec: Math.floor(OTP_TTL_MS / 1000),
  };
}

export function regenerateOtpForChallenge(challengeId: string): {
  ok: boolean;
  error?: string;
  userId?: number;
  otpCode?: string;
  expiresInSec?: number;
} {
  const db = getDb();
  const now = Date.now();

  const row = db
    .prepare('SELECT * FROM admin_otp_challenges WHERE challenge_id = ?')
    .get(challengeId) as
    | {
        challenge_id: string;
        user_id: number;
        used: number;
        expires_at: number;
        last_sent_at: number;
      }
    | undefined;

  if (!row || row.used === 1) {
    return { ok: false, error: 'Phiên xác thực OTP không tồn tại hoặc đã hết hiệu lực. Vui lòng đăng nhập lại.' };
  }

  const elapsed = now - row.last_sent_at;
  if (elapsed < OTP_RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
    return { ok: false, error: `Vui lòng đợi ${waitSec} giây trước khi yêu cầu gửi lại mã OTP.` };
  }

  const otpCode = String(randomInt(100000, 1000000));
  const otpHash = hashOtp(challengeId, otpCode);
  const expiresAt = now + OTP_TTL_MS;

  db.prepare(
    `UPDATE admin_otp_challenges
     SET otp_hash = ?, attempts = 0, expires_at = ?, last_sent_at = ?
     WHERE challenge_id = ?`
  ).run(otpHash, expiresAt, now, challengeId);

  return {
    ok: true,
    userId: row.user_id,
    otpCode,
    expiresInSec: Math.floor(OTP_TTL_MS / 1000),
  };
}

export function verifyAdminOtpChallenge(
  challengeId: string,
  otpInput: string
): {
  ok: boolean;
  userId?: number;
  error?: string;
} {
  const db = getDb();
  const now = Date.now();

  const row = db
    .prepare('SELECT * FROM admin_otp_challenges WHERE challenge_id = ?')
    .get(challengeId) as
    | {
        challenge_id: string;
        user_id: number;
        otp_hash: string;
        attempts: number;
        used: number;
        expires_at: number;
      }
    | undefined;

  if (!row || row.used === 1) {
    return { ok: false, error: 'Mã xác thực không hợp lệ hoặc đã được sử dụng. Vui lòng đăng nhập lại.' };
  }

  if (now > row.expires_at) {
    db.prepare('DELETE FROM admin_otp_challenges WHERE challenge_id = ?').run(challengeId);
    return { ok: false, error: 'Mã OTP đã hết hạn (quá 5 phút). Vui lòng bấm gửi lại mã mới.' };
  }

  if (row.attempts >= MAX_FAILED_ATTEMPTS) {
    db.prepare('DELETE FROM admin_otp_challenges WHERE challenge_id = ?').run(challengeId);
    return {
      ok: false,
      error: 'Bạn đã nhập sai mã OTP quá 5 lần. Phiên đăng nhập đã bị hủy để bảo vệ tài khoản.',
    };
  }

  const candidateHash = hashOtp(challengeId, otpInput.trim());
  const a = Buffer.from(row.otp_hash, 'hex');
  const b = Buffer.from(candidateHash, 'hex');
  const isMatch = a.length === b.length && timingSafeEqual(a, b);

  if (!isMatch) {
    const nextAttempts = row.attempts + 1;
    if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
      db.prepare('DELETE FROM admin_otp_challenges WHERE challenge_id = ?').run(challengeId);
      return {
        ok: false,
        error: 'Nhập sai mã OTP 5 lần liên tiếp! Phiên xác thực đã bị khóa, vui lòng đăng nhập lại.',
      };
    }
    db.prepare('UPDATE admin_otp_challenges SET attempts = ? WHERE challenge_id = ?').run(
      nextAttempts,
      challengeId
    );
    return {
      ok: false,
      error: `Mã OTP không chính xác (còn ${MAX_FAILED_ATTEMPTS - nextAttempts} lần thử).`,
    };
  }

  // Mark challenge as consumed so it can never be replayed
  db.prepare('DELETE FROM admin_otp_challenges WHERE challenge_id = ?').run(challengeId);
  return { ok: true, userId: row.user_id };
}

export async function dispatchAdminOtpNotification(
  adminName: string,
  otpCode: string
): Promise<{ sentViaZalo: boolean; maskedTarget: string }> {
  const settings = readSettingsFromDb();
  const phone = settings.zalo_phone || '0946772668';
  const maskedPhone =
    phone.length >= 7 ? `${phone.slice(0, 4)}***${phone.slice(-3)}` : phone;

  const otpText =
    `[BẢO MẬT ADMIN NỐM] Mã OTP xác thực 2 lớp (2FA) của ${adminName} là: ${otpCode}\n` +
    `• Hiệu lực: 5 phút\n` +
    `• Cảnh báo: Tuyệt đối KHÔNG chia sẻ mã này cho bất kỳ ai để bảo vệ cửa hàng!`;

  // Always print clearly in the local server terminal for local admin administration
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log(`║  [NỐM ADMIN 2FA] MÃ OTP ĐĂNG NHẬP QUẢN TRỊ: ${otpCode}         ║`);
  console.log('║  Hiệu lực trong 5 phút                                     ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  let sentViaZalo = false;
  const token = settings.zalo_oa_access_token.trim();
  const recipientId = settings.zalo_admin_user_id.trim();

  // 1. Push via Zalo Bot Platform (Zalo Bot Creator) or Zalo OA
  if (token && recipientId && !/\s/.test(recipientId)) {
    try {
      if (token.includes(':')) {
        const cleanToken = token.replace(/^bot/i, '');
        const res = await fetch(
          `https://bot-api.zaloplatforms.com/bot${cleanToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: recipientId, text: otpText }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok !== false) sentViaZalo = true;
      } else {
        const res = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            access_token: token,
          },
          body: JSON.stringify({
            recipient: { user_id: recipientId },
            message: { text: otpText },
          }),
        });
        if (res.ok) sentViaZalo = true;
      }
    } catch (err) {
      console.warn('Zalo OTP push warning:', err);
    }
  }

  // 2. Push via secondary Zalo/Automation Webhook if configured
  if (!sentViaZalo && settings.zalo_webhook_url.trim()) {
    try {
      const res = await fetch(settings.zalo_webhook_url.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'admin.otp',
          text: otpText,
          message: otpText,
          otp: otpCode,
          zalo_phone: phone,
        }),
      });
      if (res.ok) sentViaZalo = true;
    } catch (err) {
      console.warn('Webhook OTP push warning:', err);
    }
  }

  return { sentViaZalo, maskedTarget: maskedPhone };
}

export function recordSecurityAudit(params: {
  actorId?: number | null;
  actorEmail?: string;
  action: string;
  severity?: 'info' | 'warning' | 'critical';
  ip?: string;
  details: string;
}): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO security_audit_logs (actor_id, actor_email, action, severity, ip, details)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      params.actorId ?? null,
      params.actorEmail || 'system',
      params.action,
      params.severity || 'info',
      params.ip || '',
      params.details
    );
  } catch (err) {
    console.warn('recordSecurityAudit warning:', err);
  }
}
