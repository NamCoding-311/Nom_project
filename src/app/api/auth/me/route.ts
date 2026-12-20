import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb, isValidViPhone, normalizeViPhone } from '@/lib/db';
import { decryptUserRow, encryptField, hashPhoneBlindIndex } from '@/lib/crypto-pii';

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}

export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const body = await req.json();
  const name = String(body.name || user.name).trim();
  const phone = normalizeViPhone(body.phone ?? user.phone);
  const address = String(body.address ?? user.address).trim();

  if (!name) {
    return NextResponse.json({ error: 'Họ tên không được để trống.' }, { status: 400 });
  }

  if (!phone || !isValidViPhone(phone)) {
    return NextResponse.json(
      {
        error:
          'Số điện thoại không hợp lệ (cần gồm 10–11 chữ số và bắt đầu bằng số 0).',
      },
      { status: 400 }
    );
  }

  const db = getDb();
  const phoneHash = hashPhoneBlindIndex(phone);
  const duplicatePhone = db
    .prepare('SELECT id FROM users WHERE phone_hash = ? AND id != ?')
    .get(phoneHash, user.id);

  if (duplicatePhone) {
    return NextResponse.json(
      {
        error:
          'Số điện thoại này đã được sử dụng bởi tài khoản khác. Vui lòng nhập số điện thoại của riêng bạn.',
      },
      { status: 409 }
    );
  }

  db.prepare(
    'UPDATE users SET name = ?, phone = ?, phone_hash = ?, address = ? WHERE id = ?'
  ).run(name, encryptField(phone), phoneHash, encryptField(address), user.id);

  const updated = db
    .prepare('SELECT id, name, email, phone, address, role, created_at FROM users WHERE id = ?')
    .get(user.id) as {
    id: number;
    name: string;
    email: string;
    phone: string;
    address: string;
    role: string;
    created_at: string;
  };

  return NextResponse.json({ user: decryptUserRow(updated) });
}
