import { NextResponse } from 'next/server';
import { getDb, isValidViPhone, normalizeViPhone } from '@/lib/db';
import { createSessionCookie, hashPassword } from '@/lib/auth';
import { decryptUserRow, encryptField, hashPhoneBlindIndex } from '@/lib/crypto-pii';
import { checkRateLimit, getClientIp, recordAuthFailure } from '@/lib/security';

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const regRate = checkRateLimit(`register:${ip}`);
    if (!regRate.allowed) {
      return NextResponse.json(
        {
          error: `Bạn đã thao tác đăng ký quá nhiều lần. Vui lòng thử lại sau ${regRate.retryAfterSec} giây.`,
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = normalizeViPhone(body.phone || '');
    const address = String(body.address || '').trim();
    const password = String(body.password || '');

    if (!name || !email || !phone || !password) {
      return NextResponse.json(
        { error: 'Vui lòng điền đầy đủ họ tên, số điện thoại, email và mật khẩu.' },
        { status: 400 }
      );
    }

    if (!isValidViPhone(phone)) {
      return NextResponse.json(
        {
          error:
            'Số điện thoại không hợp lệ (cần gồm 10–11 chữ số và bắt đầu bằng số 0, ví dụ: 0988123456).',
        },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Địa chỉ email không hợp lệ.' }, { status: 400 });
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Mật khẩu cần có ít nhất 6 ký tự.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existingEmail) {
      return NextResponse.json(
        { error: 'Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác.' },
        { status: 409 }
      );
    }

    const phoneHash = hashPhoneBlindIndex(phone);
    const existingPhone = db
      .prepare('SELECT id FROM users WHERE phone_hash = ?')
      .get(phoneHash);
    if (existingPhone) {
      return NextResponse.json(
        {
          error:
            'Số điện thoại này đã được đăng ký cho một tài khoản khác. Mỗi người chỉ được dùng 1 số điện thoại duy nhất.',
        },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO users (name, email, phone, phone_hash, address, password_hash, role)
         VALUES (?, ?, ?, ?, ?, ?, 'customer')`
      )
      .run(
        name,
        email,
        encryptField(phone),
        phoneHash,
        encryptField(address),
        passwordHash
      );

    const uid = Number(result.lastInsertRowid);
    recordAuthFailure(`register:${ip}`);
    await createSessionCookie(uid, 'customer', ip);

    const user = db
      .prepare('SELECT id, name, email, phone, address, role, created_at FROM users WHERE id = ?')
      .get(uid) as {
      id: number;
      name: string;
      email: string;
      phone: string;
      address: string;
      role: string;
      created_at: string;
    };

    return NextResponse.json({ user: decryptUserRow(user) }, { status: 201 });
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ error: 'Đã xảy ra lỗi khi đăng ký tài khoản.' }, { status: 500 });
  }
}
