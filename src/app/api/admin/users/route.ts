import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { decryptUserRow } from '@/lib/crypto-pii';
import { getClientIp, recordSecurityAudit } from '@/lib/security';
import { sendZaloSecurityAlert } from '@/lib/notify';

export async function GET() {
  try {
    await requireAdmin();
    const db = getDb();

    const rawUsers = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.phone, u.address, u.role, u.created_at,
                COUNT(o.id) as order_count,
                COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_amount ELSE 0 END), 0) as total_spent
         FROM users u
         LEFT JOIN orders o ON o.user_id = u.id
         GROUP BY u.id
         ORDER BY u.role ASC, u.id DESC`
      )
      .all() as {
      id: number;
      name: string;
      email: string;
      phone: string;
      address: string;
      role: string;
      created_at: string;
      order_count: number;
      total_spent: number;
    }[];

    const users = rawUsers.map((u) => decryptUserRow(u));
    return NextResponse.json({ users });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Truy cập bị từ chối.' }, { status: 403 });
    }
    return NextResponse.json({ error: 'Không thể tải danh sách tài khoản.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const userId = Number(body.user_id);
    const nextRole = body.role === 'admin' ? 'admin' : 'customer';

    if (!userId) {
      return NextResponse.json({ error: 'Thiếu ID người dùng.' }, { status: 400 });
    }

    if (userId === admin.id && nextRole !== 'admin') {
      return NextResponse.json(
        { error: 'Bạn không thể tự hạ quyền tài khoản Admin đang đăng nhập.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const target = db
      .prepare('SELECT id, email, role FROM users WHERE id = ?')
      .get(userId) as { id: number; email: string; role: string } | undefined;

    if (!target) {
      return NextResponse.json({ error: 'Không tìm thấy tài khoản.' }, { status: 404 });
    }

    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(nextRole, userId);

    const ip = getClientIp(req);
    recordSecurityAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'CHANGE_USER_ROLE',
      severity: nextRole === 'admin' ? 'critical' : 'warning',
      ip,
      details: `Đổi quyền tài khoản ${target.email} từ "${target.role}" sang "${nextRole}"`,
    });

    if (nextRole === 'admin') {
      void sendZaloSecurityAlert(
        'Cấp quyền Quản trị viên (Admin) mới',
        `• Người thực hiện: ${admin.email} (IP: ${ip})\n• Tài khoản vừa được cấp quyền Admin: ${target.email}`
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Truy cập bị từ chối.' }, { status: 403 });
    }
    return NextResponse.json({ error: 'Không thể cập nhật phân quyền.' }, { status: 500 });
  }
}
