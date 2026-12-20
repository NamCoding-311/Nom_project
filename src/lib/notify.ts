import { getDb } from './db';
import { encryptField } from './crypto-pii';
import { readSettingsFromDb } from '@/app/api/settings/route';
import type { Order, OrderItem } from './types';

function fmtVnd(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n) + 'đ';
}

export async function sendZaloPaymentNotification(
  order: Order,
  items: OrderItem[],
  sourceLabel = 'VietQR Tự Động'
): Promise<{ sentExternal: boolean; channel: string; message: string }> {
  const settings = readSettingsFromDb();
  const db = getDb();

  const itemLines = items
    .map((it) => `${it.product_name} (${it.unit}) x${it.quantity}`)
    .join(', ');

  const message =
    `[NỐM - CỐM MỄ TRÌ] CHUYỂN KHOẢN THÀNH CÔNG!\n` +
    `• Mã đơn: #${order.order_code}\n` +
    `• Số tiền đã nhận: ${fmtVnd(order.total_amount)} (${sourceLabel})\n` +
    `• Khách hàng: ${order.customer_name} - ${order.customer_phone}\n` +
    `• Món đặt: ${itemLines}\n` +
    `• Địa chỉ: ${order.customer_address}` +
    (order.transaction_ref ? `\n• Mã GD: ${order.transaction_ref}` : '');

  let sentExternal = false;
  let channelUsed = 'admin-bell';

  const token = settings.zalo_oa_access_token.trim();
  const recipientId = settings.zalo_admin_user_id.trim();

  // 1A. Official Zalo Bot Platform (Zalo Bot Creator - Free for personal Zalo! Token has ":" or bot-api)
  if (token && recipientId) {
    if (token.includes(':')) {
      try {
        const cleanToken = token.replace(/^bot/i, '');
        const botRes = await fetch(
          `https://bot-api.zaloplatforms.com/bot${cleanToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: recipientId,
              text: message,
            }),
          }
        );
        const botData = await botRes.json().catch(() => ({}));
        if (botRes.ok && botData.ok !== false) {
          sentExternal = true;
          channelUsed = 'zalo-bot';
        }
      } catch (err) {
        console.warn('Zalo Bot Platform push error:', err);
      }
    } else {
      // 1B. Direct Zalo Official Account (OA) Message API
      try {
        const oaRes = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            access_token: token,
          },
          body: JSON.stringify({
            recipient: { user_id: recipientId },
            message: { text: message },
          }),
        });
        if (oaRes.ok) {
          sentExternal = true;
          channelUsed = 'zalo-oa';
        }
      } catch (err) {
        console.warn('Zalo OA push error:', err);
      }
    }
  }

  // 2. Zalo Bot / Automation Webhook (Zalo Bot Creator, Make, n8n, SePay/Casso Zalo bridge)
  if (settings.zalo_webhook_url.trim()) {
    try {
      const whRes = await fetch(settings.zalo_webhook_url.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: message,
          message,
          event: 'payment.succeeded',
          zalo_phone: settings.zalo_phone,
          order_code: order.order_code,
          total_amount: order.total_amount,
          payment_method: order.payment_method,
          customer_name: order.customer_name,
          customer_phone: order.customer_phone,
          customer_address: order.customer_address,
          items: itemLines,
          transaction_ref: order.transaction_ref,
        }),
      });
      if (whRes.ok) {
        sentExternal = true;
        channelUsed = channelUsed === 'zalo-oa' ? 'zalo-oa+webhook' : 'zalo-webhook';
      }
    } catch (err) {
      console.warn('Zalo Webhook push error:', err);
    }
  }

  db.prepare(
    `INSERT INTO payment_notifications (order_id, order_code, amount, channel, status, message)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    order.id,
    order.order_code,
    order.total_amount,
    channelUsed,
    sentExternal ? 'delivered_zalo' : 'logged_dashboard',
    encryptField(message)
  );

  return { sentExternal, channel: channelUsed, message };
}

export async function sendZaloSecurityAlert(
  title: string,
  details: string
): Promise<boolean> {
  try {
    const settings = readSettingsFromDb();
    const text =
      `🚨 [CẢNH BÁO AN NINH & CHỐNG LỘ DỮ LIỆU — NỐM]\n` +
      `• Sự kiện: ${title}\n` +
      `${details}\n` +
      `• Thời gian: ${new Date().toLocaleString('vi-VN')}`;

    const token = settings.zalo_oa_access_token.trim();
    const recipientId = settings.zalo_admin_user_id.trim();

    if (token && recipientId && !/\s/.test(recipientId)) {
      if (token.includes(':')) {
        const cleanToken = token.replace(/^bot/i, '');
        const res = await fetch(
          `https://bot-api.zaloplatforms.com/bot${cleanToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: recipientId, text }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok !== false) return true;
      } else {
        const res = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            access_token: token,
          },
          body: JSON.stringify({
            recipient: { user_id: recipientId },
            message: { text },
          }),
        });
        if (res.ok) return true;
      }
    }

    if (settings.zalo_webhook_url.trim()) {
      const res = await fetch(settings.zalo_webhook_url.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'security.alert',
          title,
          text,
          message: text,
        }),
      });
      if (res.ok) return true;
    }
  } catch (err) {
    console.warn('Zalo security alert push warning:', err);
  }
  return false;
}
