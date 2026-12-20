import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { encryptField, isMaskedSecretInput } from '@/lib/crypto-pii';
import { readSettingsFromDb } from '@/app/api/settings/route';

export async function POST(req: Request) {
  try {
    await requireAdmin();
    const body = await req.json();
    const inputToken = String(body.bot_token || '').trim();
    const effectiveToken = isMaskedSecretInput(inputToken)
      ? readSettingsFromDb().zalo_oa_access_token.trim()
      : inputToken;
    const rawToken = effectiveToken.replace(/^bot/i, '');
    let chatId = String(body.chat_id || '').trim();
    const action = String(body.action || 'test'); // 'detect_and_test' | 'test'

    if (!rawToken) {
      return NextResponse.json(
        { error: 'Vui lòng dán Zalo Bot Token (từ Mini App Zalo Bot Creator) vào trước.' },
        { status: 400 }
      );
    }

    // If chatId is missing or looks like a human name (has spaces, e.g. "Nam Nguyễn"), auto-fetch via getUpdates!
    if (action === 'detect_and_test' || !chatId || /\s/.test(chatId)) {
      // Ensure no webhook blocks getUpdates
      await fetch(`https://bot-api.zaloplatforms.com/bot${rawToken}/deleteWebhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }).catch(() => {});

      const updRes = await fetch(`https://bot-api.zaloplatforms.com/bot${rawToken}/getUpdates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timeout: 12 }),
      });

      const updJson = await updRes.json().catch(() => ({}));
      const resObj = Array.isArray(updJson?.result) ? updJson.result[0] : updJson?.result;
      const detectedId =
        resObj?.message?.chat?.id ||
        resObj?.chat?.id ||
        resObj?.message?.from?.id ||
        '';

      if (!detectedId) {
        return NextResponse.json(
          {
            error:
              'Chưa nhận được tin nhắn nào từ Zalo của bạn! Hãy mở Zalo trên điện thoại, nhắn 1 chữ "hi" vào con Bot của bạn trong lúc đang bấm nút này nhé.',
          },
          { status: 400 }
        );
      }

      chatId = String(detectedId);
    }

    // Send a real test notification straight to the user's Zalo!
    const testText =
      `[NỐM - CỐM MỄ TRÌ] KẾT NỐI ZALO THÀNH CÔNG!\n` +
      `Từ nay mỗi khi đơn hàng chuyển sang ĐÃ THANH TOÁN, hệ thống sẽ tự động bắn thông báo đơn cốm về thẳng Zalo này của bạn!`;

    const sendRes = await fetch(`https://bot-api.zaloplatforms.com/bot${rawToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: testText,
      }),
    });

    const sendJson = await sendRes.json().catch(() => ({}));
    if (!sendRes.ok || sendJson.ok === false) {
      return NextResponse.json(
        {
          error:
            sendJson.description ||
            'Gửi tin thử thất bại. Kiểm tra lại Bot Token và mã Chat ID (mã số/hex từ Zalo Bot, không phải tên hiển thị).',
        },
        { status: 400 }
      );
    }

    // Persist both token and detected chatId automatically into SQLite shop_settings!
    const db = getDb();
    const upsert = db.prepare(
      'INSERT INTO shop_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    upsert.run('zalo_oa_access_token', encryptField(rawToken));
    upsert.run('zalo_admin_user_id', chatId);

    return NextResponse.json({
      ok: true,
      chat_id: chatId,
      message: 'Đã tự lấy Chat ID và gửi tin nhắn thử về Zalo của bạn thành công!',
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Chỉ Admin mới được thực hiện.' }, { status: 403 });
    }
    console.error('POST /api/admin/zalo-bot-test error:', err);
    return NextResponse.json({ error: 'Không thể kết nối máy chủ Zalo Bot.' }, { status: 500 });
  }
}
