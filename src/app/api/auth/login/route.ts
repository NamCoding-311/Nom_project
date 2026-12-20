import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { createSessionCookie, verifyPassword } from '@/lib/auth';
import { decryptUserRow } from '@/lib/crypto-pii';
import {
  checkRateLimit,
  clearRateLimit,
  createAdminOtpChallenge,
  dispatchAdminOtpNotification,
  getClientIp,
  recordAuthFailure,
  recordSecurityAudit,
} from '@/lib/security';
import { sendZaloSecurityAlert } from '@/lib/notify';
import type { UserRole } from '@/lib/types';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const expectedRole = body.expectedRole as UserRole | undefined;

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Vui lòng nhập đầy đủ email và mật khẩu.' },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const rateKey = `login:${ip}:${email}`;
    const rateCheck = checkRateLimit(rateKey);

    if (!rateCheck.allowed) {
      const mins = Math.ceil(rateCheck.retryAfterSec / 60);
      return NextResponse.json(
        {
          error: `Tài khoản tạm khóa đăng nhập do nhập sai quá 5 lần liên tiếp. Vui lòng thử lại sau khoảng ${mins} phút (${rateCheck.retryAfterSec} giây).`,
        },
        { status: 429 }
      );
    }

    const db = getDb();
    const row = db
      .prepare(
        'SELECT id, name, email, phone, address, password_hash, role, created_at FROM users WHERE email = ?'
      )
      .get(email) as
      | {
          id: number;
          name: string;
          email: string;
          phone: string;
          address: string;
          password_hash: string;
          role: UserRole;
          created_at: string;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      const fail = recordAuthFailure(rateKey);
      if (fail.locked) {
        const isTargetAdmin = row?.role === 'admin' || expectedRole === 'admin';
        recordSecurityAudit({
          actorEmail: email,
          action: 'LOGIN_BRUTEFORCE_LOCKED',
          severity: isTargetAdmin ? 'critical' : 'warning',
          ip,
          details: `Nhập sai mật khẩu 5 lần liên tiếp cho "${email}" — đã khóa tạm thời 15 phút`,
        });
        if (isTargetAdmin) {
          void sendZaloSecurityAlert(
            'Phát hiện dò mật khẩu tài khoản Admin (Đã khóa 15 phút)',
            `• Email mục tiêu: ${email}\n• Địa chỉ IP: ${ip}\n• Trạng thái: Đã tự động khóa đăng nhập 15 phút`
          );
        }
        return NextResponse.json(
          {
            error:
              'Bạn đã nhập sai mật khẩu 5 lần liên tiếp! Hệ thống tạm khóa đăng nhập 15 phút để chống dò mật khẩu.',
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          error: `Email hoặc mật khẩu không chính xác (còn ${fail.remainingAttempts} lần thử trước khi tạm khóa 15 phút).`,
        },
        { status: 401 }
      );
    }

    if (expectedRole === 'admin' && row.role !== 'admin') {
      return NextResponse.json(
        {
          error:
            'Tài khoản này là tài khoản Khách hàng, không có quyền truy cập cổng Quản trị viên (Admin).',
        },
        { status: 403 }
      );
    }

    if (expectedRole === 'customer' && row.role === 'admin') {
      return NextResponse.json(
        {
          error:
            'Đây là tài khoản Quản trị viên (Admin). Vui lòng chuyển sang tab "Quản trị viên" để xác thực OTP 2 lớp.',
        },
        { status: 403 }
      );
    }

    // Valid credentials -> reset brute-force counter
    clearRateLimit(rateKey);

    // MFA / 2FA Step for Admin Accounts: Do NOT create session cookie yet — send 6-digit OTP!
    if (row.role === 'admin') {
      const challenge = createAdminOtpChallenge(row.id);
      const delivery = await dispatchAdminOtpNotification(row.name, challenge.otpCode);
      const isDevLocal = process.env.NODE_ENV !== 'production';

      return NextResponse.json({
        requires_otp: true,
        challenge_id: challenge.challengeId,
        expires_in: challenge.expiresInSec,
        sent_via_zalo: delivery.sentViaZalo,
        masked_target: delivery.maskedTarget,
        // Shown only on local dev when Zalo Bot hasn't been linked yet so owner isn't locked out while configuring
        dev_otp_hint: !delivery.sentViaZalo && isDevLocal ? challenge.otpCode : undefined,
      });
    }

    // Customer Login -> Issue revocable server-backed session cookie
    await createSessionCookie(row.id, row.role, ip);

    const { password_hash: _unused, ...user } = row;
    return NextResponse.json({ user: decryptUserRow(user) });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Đã xảy ra lỗi khi đăng nhập.' }, { status: 500 });
  }
}
