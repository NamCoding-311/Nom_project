import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import {
  dispatchAdminOtpNotification,
  regenerateOtpForChallenge,
} from '@/lib/security';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const challengeId = String(body.challenge_id || '').trim();

    if (!challengeId) {
      return NextResponse.json({ error: 'Thiếu mã phiên xác thực.' }, { status: 400 });
    }

    const regen = regenerateOtpForChallenge(challengeId);
    if (!regen.ok || !regen.otpCode || !regen.userId) {
      return NextResponse.json(
        { error: regen.error || 'Không thể gửi lại mã OTP.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const admin = db
      .prepare('SELECT name FROM users WHERE id = ?')
      .get(regen.userId) as { name: string } | undefined;

    const delivery = await dispatchAdminOtpNotification(
      admin?.name || 'Admin Nốm',
      regen.otpCode
    );
    const isDevLocal = process.env.NODE_ENV !== 'production';

    return NextResponse.json({
      ok: true,
      expires_in: regen.expiresInSec,
      sent_via_zalo: delivery.sentViaZalo,
      masked_target: delivery.maskedTarget,
      dev_otp_hint: !delivery.sentViaZalo && isDevLocal ? regen.otpCode : undefined,
    });
  } catch (err) {
    console.error('POST /api/auth/resend-otp error:', err);
    return NextResponse.json({ error: 'Không thể gửi lại mã OTP.' }, { status: 500 });
  }
}
