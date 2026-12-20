import { NextResponse } from 'next/server';
import { getDb, slugifyVi } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';

export async function GET() {
  const db = getDb();
  const categories = db
    .prepare(
      `SELECT c.*, COUNT(p.id) as product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.id ASC`
    )
    .all();

  return NextResponse.json({ categories });
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json();
    const name = String(body.name || '').trim();
    const description = String(body.description || '').trim();
    const sortOrder = Number(body.sort_order ?? 10);

    if (!name) {
      return NextResponse.json({ error: 'Tên danh mục không được để trống.' }, { status: 400 });
    }

    const db = getDb();
    let slug = slugifyVi(name);
    const exists = db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug);
    if (exists) {
      slug = `${slug}-${Date.now().toString().slice(-3)}`;
    }

    const res = db
      .prepare('INSERT INTO categories (name, slug, description, sort_order) VALUES (?, ?, ?, ?)')
      .run(name, slug, description, sortOrder);

    const category = db
      .prepare('SELECT * FROM categories WHERE id = ?')
      .get(Number(res.lastInsertRowid));

    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Chỉ Admin mới có quyền thêm danh mục.' }, { status: 403 });
    }
    console.error('POST /api/categories error:', err);
    return NextResponse.json({ error: 'Không thể tạo danh mục.' }, { status: 500 });
  }
}
