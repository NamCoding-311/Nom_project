import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser, requireAdmin } from '@/lib/auth';
import {
  constantTimeCompare,
  decryptField,
  decryptOrderRow,
} from '@/lib/crypto-pii';
import {
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  recordAuthFailure,
  recordSecurityAudit,
} from '@/lib/security';
import { readSettingsFromDb } from '@/app/api/settings/route';
import { sendZaloPaymentNotification } from '@/lib/notify';
import type { Order, OrderItem } from '@/lib/types';

function compactAlnum(s: string): string {
  return (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function findMatchingOrder(db: ReturnType<typeof getDb>, description: string): Order | null {
  const cleanDesc = compactAlnum(description);
  if (!cleanDesc.includes('NOM')) return null;

  const candidates = db
    .prepare(
      `SELECT * FROM orders
       WHERE status != 'cancelled'
       ORDER BY id DESC LIMIT 200`
    )
    .all() as Order[];

  for (const ord of candidates) {
    const cleanCode = compactAlnum(ord.order_code); // e.g. NOM4821912
    if (cleanCode && cleanDesc.includes(cleanCode)) {
      return { ...ord };
    }
  }
  return null;
}

export async function GET() {
  try {
    await requireAdmin();
    const db = getDb();
    const rawLogs = db
      .prepare('SELECT * FROM payment_notifications ORDER BY id DESC LIMIT 25')
      .all() as { id: number; message: string; [k: string]: unknown }[];
    const logs = rawLogs.map((l) => ({ ...l, message: decryptField(l.message) }));
    return NextResponse.json({ notifications: logs });
  } catch {
    return NextResponse.json({ error: 'Truy cập bị từ chối.' }, { status: 403 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const db = getDb();
    const settings = readSettingsFromDb();

    // Case A: Admin simulation test right from Admin Dashboard
    if (body.simulate_order_id) {
      const user = await getCurrentUser();
      if (!user || user.role !== 'admin') {
        return NextResponse.json({ error: 'Chỉ Admin mới được giả lập đối soát.' }, { status: 403 });
      }

      const ord = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(Number(body.simulate_order_id)) as Order | undefined;

      if (!ord) {
        return NextResponse.json({ error: 'Không tìm thấy đơn hàng để test.' }, { status: 404 });
      }

      const txRef = `TEST-VIETQR-${Date.now().toString().slice(-5)}`;
      db.prepare(
        `UPDATE orders
         SET payment_status = 'paid',
             payment_method = 'banking',
             paid_at = datetime('now', 'localtime'),
             transaction_ref = ?,
             status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END
         WHERE id = ?`
      ).run(txRef, ord.id);

      const rawUpdated = db.prepare('SELECT * FROM orders WHERE id = ?').get(ord.id) as Order;
      const updated = decryptOrderRow(rawUpdated);
      const items = db
        .prepare('SELECT * FROM order_items WHERE order_id = ?')
        .all(ord.id) as OrderItem[];

      const notifyResult = await sendZaloPaymentNotification(
        { ...updated },
        items.map((i) => ({ ...i })),
        'Test Đối Soát Tự Động'
      );

      return NextResponse.json({
        ok: true,
        simulated: true,
        order_code: updated.order_code,
        notify: notifyResult,
      });
    }

    // Case B: Real Bank Webhook (Compatible with SePay.vn, Casso.vn, PayOS / Custom Webhook)
    const ip = getClientIp(req);
    const whRateKey = `webhook:${ip}`;
    const whRate = checkRateLimit(whRateKey);
    if (!whRate.allowed) {
      return NextResponse.json({ error: 'Too many invalid webhook attempts' }, { status: 429 });
    }

    const authHeader = req.headers.get('authorization') || '';
    const secureToken =
      req.headers.get('secure-token') ||
      req.headers.get('x-webhook-secret') ||
      authHeader.replace(/^Apikey\s+/i, '').replace(/^Bearer\s+/i, '').trim();

    const expectedSecret = settings.payment_webhook_secret.trim();
    if (!expectedSecret || !constantTimeCompare(secureToken, expectedSecret)) {
      const fail = recordAuthFailure(whRateKey);
      if (fail.locked) {
        recordSecurityAudit({
          actorEmail: 'external-webhook',
          action: 'WEBHOOK_BRUTEFORCE_BLOCKED',
          severity: 'critical',
          ip,
          details: 'Chặn IP dò khóa Bank Webhook sai 5 lần liên tiếp (tạm khóa 15 phút)',
        });
      }
      return NextResponse.json({ error: 'Invalid webhook secret' }, { status: 401 });
    }
    clearRateLimit(whRateKey);

    // Normalize transactions array (Casso sends { data: [...] }, SePay sends single object)
    const rawTxList: { content: string; amount: number; ref: string }[] = [];

    if (Array.isArray(body.data)) {
      for (const tx of body.data) {
        rawTxList.push({
          content: String(tx.description || tx.content || ''),
          amount: Number(tx.amount || tx.transferAmount || 0),
          ref: String(tx.tid || tx.id || tx.referenceCode || ''),
        });
      }
    } else {
      if (body.transferType && body.transferType !== 'in') {
        return NextResponse.json({ ok: true, ignored: 'outgoing_transfer' });
      }
      rawTxList.push({
        content: String(body.content || body.description || body.addInfo || ''),
        amount: Number(body.transferAmount || body.amount || 0),
        ref: String(body.referenceCode || body.tid || body.id || ''),
      });
    }

    const processedOrders: string[] = [];

    for (const tx of rawTxList) {
      if (!tx.content || tx.amount <= 0) continue;
      const matched = findMatchingOrder(db, tx.content);
      if (!matched) continue;

      if (matched.payment_status === 'paid') {
        continue; // Idempotent: already marked paid
      }

      if (tx.amount < matched.total_amount) {
        continue; // Underpaid: keep pending for manual review
      }

      db.prepare(
        `UPDATE orders
         SET payment_status = 'paid',
             payment_method = 'banking',
             paid_at = datetime('now', 'localtime'),
             transaction_ref = ?,
             status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END
         WHERE id = ?`
      ).run(tx.ref || 'BANK-WEBHOOK', matched.id);

      const rawUpdated = db.prepare('SELECT * FROM orders WHERE id = ?').get(matched.id) as Order;
      const updated = decryptOrderRow(rawUpdated);
      const items = db
        .prepare('SELECT * FROM order_items WHERE order_id = ?')
        .all(matched.id) as OrderItem[];

      await sendZaloPaymentNotification(
        { ...updated },
        items.map((i) => ({ ...i })),
        'Ngân Hàng Báo Tiền Về (VietQR)'
      );
      processedOrders.push(updated.order_code);
    }

    return NextResponse.json({
      success: true,
      matched_orders: processedOrders,
    });
  } catch (err) {
    console.error('POST /api/webhooks/payment error:', err);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
