import { NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { SePayPgClient } from 'sepay-pg-node';
import { getDb } from '@/lib/db';
import { getCurrentUser, getSigningSecret } from '@/lib/auth';
import { readSettingsFromDb } from '@/app/api/settings/route';
import type { Order } from '@/lib/types';

export function makeSepayReturnSig(orderId: number, orderCode: string, secret: string): string {
  const effectiveKey = secret || getSigningSecret();
  return createHmac('sha256', effectiveKey)
    .update(`${orderId}:${orderCode}:success`)
    .digest('hex')
    .slice(0, 32);
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Vui lòng đăng nhập để thanh toán.' }, { status: 401 });
    }

    const body = await req.json();
    const orderId = Number(body.order_id || 0);
    const orderCodeParam = String(body.order_code || '').trim();

    const db = getDb();
    const order = (
      orderId > 0
        ? db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId)
        : db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCodeParam)
    ) as Order | undefined;

    if (!order) {
      return NextResponse.json({ error: 'Không tìm thấy đơn hàng.' }, { status: 404 });
    }

    if (user.role !== 'admin' && order.user_id !== user.id) {
      return NextResponse.json({ error: 'Không có quyền thanh toán đơn này.' }, { status: 403 });
    }

    const settings = readSettingsFromDb();
    const merchantId = settings.sepay_merchant_id.trim();
    const secretKey = settings.sepay_secret_key.trim();
    const env = settings.sepay_env === 'production' ? 'production' : 'sandbox';

    if (!merchantId || !secretKey) {
      return NextResponse.json(
        {
          error:
            'Chưa điền Merchant ID và Secret Key của SePay! Vui lòng vào trang Admin → tab "Cấu hình QR, Zalo & AI" → mục SePay Payment Gateway để điền mã.',
          missing_config: true,
        },
        { status: 400 }
      );
    }

    const client = new SePayPgClient({
      env,
      merchant_id: merchantId,
      secret_key: secretKey,
    });

    const origin = new URL(req.url).origin;
    const sig = makeSepayReturnSig(order.id, order.order_code, secretKey);

    const checkoutUrl = client.checkout.initCheckoutUrl();
    const checkoutFormFields = client.checkout.initOneTimePaymentFields({
      payment_method: 'BANK_TRANSFER',
      order_invoice_number: order.order_code,
      order_amount: Math.round(order.total_amount),
      currency: 'VND',
      order_description: `Thanh toan don com ${order.order_code}`,
      customer_id: String(order.user_id || user.id),
      success_url: `${origin}/api/sepay/return?order_id=${order.id}&order_code=${encodeURIComponent(
        order.order_code
      )}&result=success&sig=${sig}`,
      error_url: `${origin}/api/sepay/return?order_id=${order.id}&order_code=${encodeURIComponent(
        order.order_code
      )}&result=error`,
      cancel_url: `${origin}/api/sepay/return?order_id=${order.id}&order_code=${encodeURIComponent(
        order.order_code
      )}&result=cancel`,
    });

    return NextResponse.json({
      checkoutUrl,
      fields: checkoutFormFields,
      env,
    });
  } catch (err) {
    console.error('POST /api/sepay/checkout error:', err);
    return NextResponse.json(
      { error: 'Không thể khởi tạo phiên thanh toán SePay PG.' },
      { status: 500 }
    );
  }
}
