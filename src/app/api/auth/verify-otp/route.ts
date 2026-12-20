import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { createSessionCookie } from '@/lib/auth';
import { decryptUserRow } from '@/lib/crypto-pii';
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  recordAuthFailure,
  verifyAdminOtpChallenge,
} from '@/lib/security';
import type { User } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const challengeId = String(body.challenge_id || '').trim();
    const otpCode = String(body.otp_code || '').trim();

    if (!challengeId || !/^[0-9]{6}$/.test(otpCode)) {
      return NextResponse.json(
        { error: 'Vui lòng nhập đủ mã OTP gồm 6 chữ số.' },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const rateKey = `otp:${ip}`;
    const rateCheck = checkRateLimit(rateKey);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          error: `Tạm khóa xác thực OTP do nhập sai quá nhiều lần. Vui lòng thử lại sau ${rateCheck.retryAfterSec} giây.`,
        },
        { status: 429 }
      );
    }

    const verified = verifyAdminOtpChallenge(challengeId, otpCode);
    if (!verified.ok || !verified.userId) {
      recordAuthFailure(rateKey);
      return NextResponse.json(
        { error: verified.error || 'Mã OTP không chính xác.' },
        { status: 401 }
      );
    }

    const db = getDb();
    const admin = db
      .prepare(
        'SELECT id, name, email, phone, address, role, created_at FROM users WHERE id = ? AND role = ?'
      )
      .get(verified.userId, 'admin') as User | undefined;

    if (!admin) {
      return NextResponse.json({ error: 'Không tìm thấy tài khoản Quản trị viên.' }, { status: 403 });
    }

    clearRateLimit(rateKey);
    await createSessionCookie(admin.id, 'admin', ip);

    return NextResponse.json({ user: decryptUserRow(admin) });
  } catch (err) {
    console.error('POST /api/auth/verify-otp error:', err);
    return NextResponse.json({ error: 'Lỗi khi xác thực mã OTP.' }, { status: 500 });
  }
}
