import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { decryptOrderRow } from '@/lib/crypto-pii';
import { sendZaloPaymentNotification } from '@/lib/notify';
import type { Order, OrderItem, OrderStatus, PaymentStatus } from '@/lib/types';

const VALID_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'shipping',
  'completed',
  'cancelled',
];

const VALID_PAYMENT_STATUSES: PaymentStatus[] = ['unpaid', 'verifying', 'paid'];

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const { id } = await context.params;
  const db = getDb();
  const order = db
    .prepare('SELECT * FROM orders WHERE id = ? OR order_code = ?')
    .get(Number(id) || -1, id) as Order | undefined;

  if (!order) {
    return NextResponse.json({ error: 'Không tìm thấy đơn hàng.' }, { status: 404 });
  }

  if (user.role !== 'admin' && order.user_id !== user.id) {
    return NextResponse.json({ error: 'Không có quyền xem đơn này.' }, { status: 403 });
  }

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  return NextResponse.json({ order: { ...decryptOrderRow(order), items } });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
    }

    const { id } = await context.params;
    const body = await req.json();
    const nextStatus = body.status as OrderStatus | undefined;
    const nextPaymentStatus = body.payment_status as PaymentStatus | undefined;

    const db = getDb();
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(id)) as
      | Order
      | undefined;

    if (!order) {
      return NextResponse.json({ error: 'Không tìm thấy đơn hàng.' }, { status: 404 });
    }

    // Customer actions:
    // 1. Report "Tôi đã chuyển khoản" -> sets payment_status = 'verifying'
    // 2. Cancel their own pending order
    if (user.role !== 'admin') {
      if (order.user_id !== user.id) {
        return NextResponse.json({ error: 'Không có quyền thao tác đơn hàng này.' }, { status: 403 });
      }

      if (nextPaymentStatus === 'verifying' && !nextStatus) {
        if (order.payment_status === 'paid') {
          return NextResponse.json({ order: decryptOrderRow(order) });
        }
        db.prepare("UPDATE orders SET payment_status = 'verifying' WHERE id = ?").run(order.id);
        const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Order;
        const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
        return NextResponse.json({ order: { ...decryptOrderRow(updated), items } });
      }

      if (nextStatus !== 'cancelled' || order.status !== 'pending') {
        return NextResponse.json(
          { error: 'Khách hàng chỉ có thể hủy đơn khi đơn đang ở trạng thái Chờ xác nhận.' },
          { status: 400 }
        );
      }
    }

    if (nextStatus && !VALID_STATUSES.includes(nextStatus)) {
      return NextResponse.json({ error: 'Trạng thái đơn hàng không hợp lệ.' }, { status: 400 });
    }

    if (nextPaymentStatus && !VALID_PAYMENT_STATUSES.includes(nextPaymentStatus)) {
      return NextResponse.json({ error: 'Trạng thái thanh toán không hợp lệ.' }, { status: 400 });
    }

    let becamePaid = false;
    const isCurrentlyDeducted = Number(order.stock_deducted ?? (order.status === 'cancelled' ? 0 : 1)) === 1;

    db.exec('BEGIN');
    try {
      // Case 1: Active/Completed -> Cancelled: Restore stock back to original level ONLY if currently deducted
      if (nextStatus === 'cancelled' && isCurrentlyDeducted) {
        const items = db
          .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
          .all(order.id) as { product_id: number | null; quantity: number }[];
        const restoreStock = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
        for (const it of items) {
          if (it.product_id) {
            restoreStock.run(it.quantity, it.product_id);
          }
        }
        db.prepare('UPDATE orders SET stock_deducted = 0 WHERE id = ?').run(order.id);
      }

      // Case 2: Cancelled -> Active/Completed: Re-deduct stock so toggling never inflates inventory!
      if (nextStatus && nextStatus !== 'cancelled' && !isCurrentlyDeducted) {
        const items = db
          .prepare('SELECT product_id, product_name, quantity FROM order_items WHERE order_id = ?')
          .all(order.id) as {
          product_id: number | null;
          product_name: string;
          quantity: number;
        }[];
        const getProdStock = db.prepare('SELECT stock, name FROM products WHERE id = ?');
        const deductStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');

        for (const it of items) {
          if (it.product_id) {
            const p = getProdStock.get(it.product_id) as { stock: number; name: string } | undefined;
            if (p && p.stock < it.quantity) {
              throw new Error(
                `STOCK_ERR:Món "${p.name}" hiện chỉ còn ${p.stock} phần trong kho, không đủ để mở lại đơn đã hủy này.`
              );
            }
            deductStock.run(it.quantity, it.product_id);
          }
        }
        db.prepare('UPDATE orders SET stock_deducted = 1 WHERE id = ?').run(order.id);
      }

      if (nextStatus) {
        db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(nextStatus, order.id);
        // When order is marked completed, auto-mark paid if still unpaid
        if (nextStatus === 'completed' && order.payment_status !== 'paid' && !nextPaymentStatus) {
          becamePaid = true;
          db.prepare(
            "UPDATE orders SET payment_status = 'paid', paid_at = datetime('now', 'localtime') WHERE id = ?"
          ).run(order.id);
        }
      }

      if (nextPaymentStatus) {
        if (nextPaymentStatus === 'paid' && order.payment_status !== 'paid') {
          becamePaid = true;
          db.prepare(
            "UPDATE orders SET payment_status = 'paid', paid_at = datetime('now', 'localtime') WHERE id = ?"
          ).run(order.id);
        } else if (nextPaymentStatus !== 'paid') {
          db.prepare("UPDATE orders SET payment_status = ?, paid_at = '' WHERE id = ?").run(
            nextPaymentStatus,
            order.id
          );
        }
      }

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const rawUpdated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Order;
    const updated = decryptOrderRow(rawUpdated);
    const items = db
      .prepare('SELECT * FROM order_items WHERE order_id = ?')
      .all(order.id) as OrderItem[];

    if (becamePaid && updated.payment_method === 'banking') {
      await sendZaloPaymentNotification(
        { ...updated },
        items.map((i) => ({ ...i })),
        'Admin Xác Nhận Đã Nhận CK'
      );
    }

    return NextResponse.json({ order: { ...updated, items } });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('STOCK_ERR:')) {
      return NextResponse.json({ error: err.message.slice('STOCK_ERR:'.length) }, { status: 400 });
    }
    console.error('PATCH /api/orders/[id] error:', err);
    return NextResponse.json({ error: 'Không thể cập nhật đơn hàng.' }, { status: 500 });
  }
}
