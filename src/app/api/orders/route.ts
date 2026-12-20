import { NextResponse } from 'next/server';
import { randomInt } from 'node:crypto';
import { getDb, normalizeViPhone } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import {
  decryptOrderRow,
  encryptField,
  hashPhoneBlindIndex,
} from '@/lib/crypto-pii';
import type { Order, OrderItem } from '@/lib/types';

const FREE_SHIP_THRESHOLD = 300000; // Free shipping for orders >= 300,000 VND
const SHIPPING_FEE = 5000; // Flat shipping fee of 50,000 VND for orders below the threshold

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Vui lòng đăng nhập để xem đơn hàng.' }, { status: 401 });
    }

    const db = getDb();
    let orders: Order[];

    if (user.role === 'admin') {
      orders = db
        .prepare(
          `SELECT o.*, u.email as user_email
           FROM orders o
           LEFT JOIN users u ON o.user_id = u.id
           ORDER BY o.id DESC`
        )
        .all() as Order[];
    } else {
      orders = db
        .prepare(
          `SELECT * FROM orders
           WHERE user_id = ?
           ORDER BY id DESC`
        )
        .all(user.id) as Order[];
    }

    const getItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
    const hydrated = orders.map((order) => ({
      ...decryptOrderRow(order),
      items: (getItems.all(order.id) as OrderItem[]).map((it) => ({ ...it })),
    }));

    return NextResponse.json({ orders: hydrated });
  } catch (err) {
    console.error('GET /api/orders error:', err);
    return NextResponse.json({ error: 'Không thể tải danh sách đơn hàng.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Vui lòng đăng nhập tài khoản Khách hàng để đặt món cốm.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const customerName = String(body.customer_name || user.name || '').trim();
    const customerPhone = String(body.customer_phone || user.phone || '').trim();
    const customerAddress = String(body.customer_address || user.address || '').trim();
    const note = String(body.note || '').trim();
    const paymentMethod = body.payment_method === 'cod' ? 'cod' : 'banking';
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!customerName || !customerPhone || !customerAddress) {
      return NextResponse.json(
        { error: 'Vui lòng nhập đầy đủ họ tên, số điện thoại và địa chỉ nhận cốm.' },
        { status: 400 }
      );
    }

    if (rawItems.length === 0) {
      return NextResponse.json({ error: 'Giỏ hàng đang trống.' }, { status: 400 });
    }

    const db = getDb();
    db.exec('BEGIN');

    try {
      let subtotal = 0;
      const verifiedItems: {
        productId: number;
        name: string;
        image: string;
        unit: string;
        price: number;
        quantity: number;
      }[] = [];

      for (const item of rawItems) {
        const pid = Number(item.product_id);
        const qty = Math.max(1, Number(item.quantity || 1));

        const prod = db
          .prepare('SELECT * FROM products WHERE id = ? AND is_active = 1')
          .get(pid) as
          | {
              id: number;
              name: string;
              image_url: string;
              unit: string;
              price: number;
              stock: number;
            }
          | undefined;

        if (!prod) {
          throw new Error(`Sản phẩm trong giỏ không còn tồn tại hoặc đã tạm ngừng bán.`);
        }

        if (prod.stock < qty) {
          throw new Error(`Món "${prod.name}" chỉ còn ${prod.stock} phần trong mẻ hôm nay.`);
        }

        subtotal += prod.price * qty;
        verifiedItems.push({
          productId: prod.id,
          name: prod.name,
          image: prod.image_url,
          unit: prod.unit,
          price: prod.price,
          quantity: qty,
        });
      }

      const shippingFee = subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
      const totalAmount = subtotal + shippingFee;

      // Cryptographically random unpredictable order code (prevents sequential order scraping)
      const orderCode = `NOM-${randomInt(100000, 999999)}${randomInt(10, 99)}`;

      const orderRes = db
        .prepare(
          `INSERT INTO orders (
            order_code, user_id, customer_name, customer_phone, customer_address,
            note, payment_method, payment_status, stock_deducted, status, total_amount
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'unpaid', 1, 'pending', ?)`
        )
        .run(
          orderCode,
          user.id,
          customerName,
          encryptField(customerPhone),
          encryptField(customerAddress),
          encryptField(note),
          paymentMethod,
          totalAmount
        );

      const orderId = Number(orderRes.lastInsertRowid);
      const insertItem = db.prepare(
        `INSERT INTO order_items (
          order_id, product_id, product_name, product_image, unit, price, quantity
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      const decStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');

      for (const it of verifiedItems) {
        insertItem.run(orderId, it.productId, it.name, it.image, it.unit, it.price, it.quantity);
        decStock.run(it.quantity, it.productId);
      }

      if (!user.phone || !user.address) {
        const cleanPhone = normalizeViPhone(customerPhone);
        const cleanPhoneHash = cleanPhone ? hashPhoneBlindIndex(cleanPhone) : '';
        const phoneTaken = cleanPhoneHash
          ? db
              .prepare('SELECT id FROM users WHERE phone_hash = ? AND id != ?')
              .get(cleanPhoneHash, user.id)
          : true;
        const nextPlainPhone = user.phone || (!phoneTaken ? cleanPhone : '');
        const nextPhoneHash = nextPlainPhone ? hashPhoneBlindIndex(nextPlainPhone) : '';
        db.prepare(
          'UPDATE users SET phone = ?, phone_hash = ?, address = ? WHERE id = ?'
        ).run(
          encryptField(nextPlainPhone),
          nextPhoneHash,
          encryptField(user.address || customerAddress),
          user.id
        );
      }

      db.exec('COMMIT');

      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Order;
      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

      return NextResponse.json(
        { order: { ...decryptOrderRow(order), items } },
        { status: 201 }
      );
    } catch (txErr) {
      db.exec('ROLLBACK');
      const msg = txErr instanceof Error ? txErr.message : 'Lỗi khi xử lý đơn hàng.';
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  } catch (err) {
    console.error('POST /api/orders error:', err);
    return NextResponse.json({ error: 'Không thể tạo đơn hàng.' }, { status: 500 });
  }
}
