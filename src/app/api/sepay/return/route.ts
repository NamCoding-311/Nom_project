import { NextResponse } from 'next/server';
import { SePayPgClient } from 'sepay-pg-node';
import { getDb } from '@/lib/db';
import { constantTimeCompare, decryptOrderRow } from '@/lib/crypto-pii';
import { readSettingsFromDb } from '@/app/api/settings/route';
import { sendZaloPaymentNotification } from '@/lib/notify';
import { makeSepayReturnSig } from '@/app/api/sepay/checkout/route';
import type { Order, OrderItem } from '@/lib/types';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;
  const orderId = Number(url.searchParams.get('order_id') || 0);
  const orderCode = (url.searchParams.get('order_code') || '').trim();
  const result = url.searchParams.get('result') || '';
  const sig = url.searchParams.get('sig') || '';

  if (result !== 'success' || !orderId || !orderCode) {
    return NextResponse.redirect(
      `${origin}/tai-khoan?sepay=${encodeURIComponent(result || 'cancel')}&order=${encodeURIComponent(
        orderCode
      )}`
    );
  }

  try {
    const db = getDb();
    const settings = readSettingsFromDb();
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Order | undefined;

    if (!order || order.order_code !== orderCode) {
      return NextResponse.redirect(`${origin}/tai-khoan?sepay=not_found`);
    }

    const expectedSig = makeSepayReturnSig(
      order.id,
      order.order_code,
      settings.sepay_secret_key.trim()
    );

    let verifiedPaid = Boolean(sig && constantTimeCompare(sig, expectedSig));
    let txRef = `SEPAY-PG-${settings.sepay_env?.toUpperCase() || 'SANDBOX'}`;

    // Also query SePay Open API directly when credentials exist to confirm remote status
    if (settings.sepay_merchant_id.trim() && settings.sepay_secret_key.trim()) {
      try {
        const client = new SePayPgClient({
          env: settings.sepay_env === 'production' ? 'production' : 'sandbox',
          merchant_id: settings.sepay_merchant_id.trim(),
          secret_key: settings.sepay_secret_key.trim(),
        });
        const remote = await client.order.retrieve(order.order_code);
        const remoteData = remote?.data?.data || remote?.data || {};
        const remoteStatus = String(
          remoteData.order_status || remoteData.status || ''
        ).toUpperCase();
        if (['CAPTURED', 'PAID', 'SUCCESS', 'COMPLETED'].includes(remoteStatus)) {
          verifiedPaid = true;
          txRef = String(remoteData.id || remoteData.order_id || txRef);
        }
      } catch (apiErr) {
        // Keep verifiedPaid from HMAC return signature if sandbox API endpoint lags
        console.warn('SePay order.retrieve warning:', apiErr);
      }
    }

    if (verifiedPaid && order.payment_status !== 'paid') {
      db.prepare(
        `UPDATE orders
         SET payment_status = 'paid',
             payment_method = 'banking',
             paid_at = datetime('now', 'localtime'),
             transaction_ref = ?,
             status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END
         WHERE id = ?`
      ).run(txRef, order.id);

      const rawUpdated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Order;
      const updated = decryptOrderRow(rawUpdated);
      const items = db
        .prepare('SELECT * FROM order_items WHERE order_id = ?')
        .all(order.id) as OrderItem[];

      await sendZaloPaymentNotification(
        { ...updated },
        items.map((i) => ({ ...i })),
        `Cổng SePay PG (${settings.sepay_env === 'production' ? 'Production' : 'Sandbox'})`
      );
    }

    return NextResponse.redirect(
      `${origin}/tai-khoan?sepay=paid&order=${encodeURIComponent(order.order_code)}`
    );
  } catch (err) {
    console.error('GET /api/sepay/return error:', err);
    return NextResponse.redirect(`${origin}/tai-khoan?sepay=error`);
  }
}
