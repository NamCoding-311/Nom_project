import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const product = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM products p LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = ? OR p.slug = ?`
    )
    .get(id, id);

  if (!product) {
    return NextResponse.json({ error: 'Không tìm thấy sản phẩm.' }, { status: 404 });
  }

  return NextResponse.json({ product });
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();

    const db = getDb();
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(id)) as
      | Record<string, unknown>
      | undefined;

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy sản phẩm.' }, { status: 404 });
    }

    const name = String(body.name ?? existing.name).trim();
    const shortDesc = String(body.short_desc ?? existing.short_desc).trim();
    const description = String(body.description ?? existing.description).trim();
    const price = Number(body.price ?? existing.price);
    const originalPrice =
      body.original_price === '' || body.original_price === null
        ? null
        : Number(body.original_price ?? existing.original_price);
    const categoryId =
      body.category_id !== undefined
        ? body.category_id
          ? Number(body.category_id)
          : null
        : (existing.category_id as number | null);
    const unit = String(body.unit ?? existing.unit).trim();
    const stock = Number(body.stock ?? existing.stock);
    const imageUrl = String(body.image_url ?? existing.image_url).trim();
    const badge = String(body.badge ?? existing.badge).trim();
    const isFeatured =
      body.is_featured !== undefined ? (body.is_featured ? 1 : 0) : Number(existing.is_featured);
    const isActive =
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : Number(existing.is_active);
    const shelfLife = String(body.shelf_life ?? existing.shelf_life).trim();
    const origin = String(body.origin ?? existing.origin).trim();

    db.prepare(
      `UPDATE products SET
        category_id = ?, name = ?, short_desc = ?, description = ?, price = ?,
        original_price = ?, unit = ?, stock = ?, image_url = ?, badge = ?,
        is_featured = ?, is_active = ?, shelf_life = ?, origin = ?
       WHERE id = ?`
    ).run(
      categoryId,
      name,
      shortDesc,
      description,
      price,
      originalPrice,
      unit,
      stock,
      imageUrl,
      badge,
      isFeatured,
      isActive,
      shelfLife,
      origin,
      Number(id)
    );

    const updated = db
      .prepare(
        `SELECT p.*, c.name as category_name, c.slug as category_slug
         FROM products p LEFT JOIN categories c ON p.category_id = c.id
         WHERE p.id = ?`
      )
      .get(Number(id));

    return NextResponse.json({ product: updated });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Chỉ Admin mới có quyền chỉnh sửa sản phẩm.' }, { status: 403 });
    }
    console.error('PUT /api/products/[id] error:', err);
    return NextResponse.json({ error: 'Không thể cập nhật sản phẩm.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const db = getDb();
    db.prepare('DELETE FROM products WHERE id = ?').run(Number(id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Chỉ Admin mới có quyền xóa sản phẩm.' }, { status: 403 });
    }
    console.error('DELETE /api/products/[id] error:', err);
    return NextResponse.json({ error: 'Không thể xóa sản phẩm.' }, { status: 500 });
  }
}
