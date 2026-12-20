import { NextResponse } from 'next/server';
import { getDb, slugifyVi } from '@/lib/db';
import { getCurrentUser, requireAdmin } from '@/lib/auth';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const categorySlug = searchParams.get('category') || '';
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const includeInactive = searchParams.get('all') === '1';

    const user = includeInactive ? await getCurrentUser() : null;
    const isAdmin = user?.role === 'admin';

    const db = getDb();
    let sql = `
      SELECT p.*, c.name as category_name, c.slug as category_slug
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE 1 = 1
    `;
    const params: (string | number)[] = [];

    if (!includeInactive || !isAdmin) {
      sql += ' AND p.is_active = 1';
    }

    if (categorySlug && categorySlug !== 'all') {
      sql += ' AND c.slug = ?';
      params.push(categorySlug);
    }

    if (q) {
      sql += ' AND (LOWER(p.name) LIKE ? OR LOWER(p.short_desc) LIKE ? OR LOWER(p.badge) LIKE ?)';
      const pat = `%${q}%`;
      params.push(pat, pat, pat);
    }

    sql += ' ORDER BY p.is_featured DESC, p.id DESC';

    const products = db.prepare(sql).all(...params);
    return NextResponse.json({ products });
  } catch (err) {
    console.error('GET /api/products error:', err);
    return NextResponse.json({ error: 'Không thể tải danh sách sản phẩm.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json();

    const name = String(body.name || '').trim();
    const shortDesc = String(body.short_desc || '').trim();
    const description = String(body.description || shortDesc).trim();
    const price = Number(body.price || 0);
    const originalPrice = body.original_price ? Number(body.original_price) : null;
    const categoryId = body.category_id ? Number(body.category_id) : null;
    const unit = String(body.unit || 'Gói 300g').trim();
    const stock = Number(body.stock ?? 50);
    const imageUrl = String(body.image_url || '/images/products/com-tuoi.jpg').trim();
    const badge = String(body.badge || '').trim();
    const isFeatured = body.is_featured ? 1 : 0;
    const isActive = body.is_active === false ? 0 : 1;
    const shelfLife = String(body.shelf_life || 'Trong ngày').trim();
    const origin = String(body.origin || 'Làng Cốm Mễ Trì, Hà Nội').trim();

    if (!name || price <= 0) {
      return NextResponse.json(
        { error: 'Vui lòng nhập tên sản phẩm và giá bán hợp lệ (> 0đ).' },
        { status: 400 }
      );
    }

    const db = getDb();
    let slug = slugifyVi(name);
    const exists = db.prepare('SELECT id FROM products WHERE slug = ?').get(slug);
    if (exists) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const res = db
      .prepare(
        `INSERT INTO products (
          category_id, name, slug, short_desc, description, price, original_price,
          unit, stock, image_url, badge, is_featured, is_active, shelf_life, origin
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        categoryId,
        name,
        slug,
        shortDesc || name,
        description || shortDesc || name,
        price,
        originalPrice,
        unit,
        stock,
        imageUrl,
        badge,
        isFeatured,
        isActive,
        shelfLife,
        origin
      );

    const product = db
      .prepare(
        `SELECT p.*, c.name as category_name, c.slug as category_slug
         FROM products p LEFT JOIN categories c ON p.category_id = c.id
         WHERE p.id = ?`
      )
      .get(Number(res.lastInsertRowid));

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Chỉ Admin mới có quyền thêm sản phẩm.' }, { status: 403 });
    }
    console.error('POST /api/products error:', err);
    return NextResponse.json({ error: 'Không thể thêm sản phẩm.' }, { status: 500 });
  }
}
