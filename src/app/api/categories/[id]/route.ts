import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const db = getDb();
    db.prepare('DELETE FROM categories WHERE id = ?').run(Number(id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Chỉ Admin mới có quyền xóa danh mục.' }, { status: 403 });
    }
    return NextResponse.json({ error: 'Không thể xóa danh mục.' }, { status: 500 });
  }
}
