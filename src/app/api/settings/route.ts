import { NextResponse } from 'next/server';
import { ENCRYPTED_SETTING_KEYS, getDb } from '@/lib/db';
import { getCurrentUser, requireAdmin } from '@/lib/auth';
import {
  decryptField,
  encryptField,
  isMaskedSecretInput,
  maskSecretValue,
} from '@/lib/crypto-pii';
import { getClientIp, recordSecurityAudit } from '@/lib/security';
import { sendZaloSecurityAlert } from '@/lib/notify';
import type { AdminShopSettings, PublicShopSettings } from '@/lib/types';

const MASKED_BROWSER_KEYS = [
  'gemini_api_key',
  'zalo_oa_access_token',
  'sepay_secret_key',
] as const;

export function readSettingsFromDb(): AdminShopSettings {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS shop_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  const rows = db.prepare('SELECT key, value FROM shop_settings').all() as {
    key: string;
    value: string;
  }[];

  const map: Record<string, string> = {};
  const encryptedSet = new Set<string>(ENCRYPTED_SETTING_KEYS);
  for (const r of rows) {
    map[r.key] = encryptedSet.has(r.key) ? decryptField(r.value) : r.value;
  }

  const geminiKey = map.gemini_api_key || process.env.GEMINI_API_KEY || '';
  const sepayMerchantId = map.sepay_merchant_id || process.env.SEPAY_MERCHANT_ID || '';
  const sepaySecretKey = map.sepay_secret_key || process.env.SEPAY_SECRET_KEY || '';
  const sepayEnv =
    (map.sepay_env || process.env.SEPAY_ENV) === 'production' ? 'production' : 'sandbox';

  const validFonts = [
    'fraunces-jakarta',
    'lora-jakarta',
    'baloo-quicksand',
    'jakarta-clean',
  ] as const;
  const rawFont = map.font_pair || 'fraunces-jakarta';
  const fontPair = (validFonts as readonly string[]).includes(rawFont)
    ? (rawFont as (typeof validFonts)[number])
    : 'fraunces-jakarta';

  return {
    bank_id: map.bank_id || 'MB',
    bank_name: map.bank_name || 'MBBank (Ngân hàng Quân Đội)',
    bank_account_no: map.bank_account_no || '0946772668',
    bank_account_name: map.bank_account_name || 'COM ME TRI NOM',
    zalo_phone: map.zalo_phone || '0946772668',
    hotline: map.hotline || '0946 772 668',
    address:
      map.address || 'Làng Cốm Mễ Trì, Nam Từ Liêm, Hà Nội (Cơ sở gia truyền 20 năm)',
    assistant_name: map.assistant_name || 'Bé Cốm Nốm — Trợ lý Cốm Mễ Trì',
    font_pair: fontPair,
    gemini_api_key: map.gemini_api_key || '',
    has_gemini_key: Boolean(geminiKey.trim()),
    payment_webhook_secret: map.payment_webhook_secret || '',
    zalo_webhook_url: map.zalo_webhook_url || '',
    zalo_oa_access_token: map.zalo_oa_access_token || '',
    zalo_admin_user_id: map.zalo_admin_user_id || '',
    sepay_env: sepayEnv,
    sepay_merchant_id: sepayMerchantId,
    sepay_secret_key: sepaySecretKey,
    sepay_pg_enabled: Boolean(sepayMerchantId.trim() && sepaySecretKey.trim()),
  };
}

/**
 * Masks API tokens before returning to Admin browser so DevTools / XSS / extensions
 * can never exfiltrate raw Gemini, Zalo Bot, or SePay secret keys.
 */
export function toMaskedAdminSettings(full: AdminShopSettings): AdminShopSettings {
  return {
    ...full,
    gemini_api_key: maskSecretValue(full.gemini_api_key),
    zalo_oa_access_token: maskSecretValue(full.zalo_oa_access_token),
    sepay_secret_key: maskSecretValue(full.sepay_secret_key),
  };
}

export function toPublicSettings(full: AdminShopSettings): PublicShopSettings {
  return {
    bank_id: full.bank_id,
    bank_name: full.bank_name,
    bank_account_no: full.bank_account_no,
    bank_account_name: full.bank_account_name,
    zalo_phone: full.zalo_phone,
    hotline: full.hotline,
    address: full.address,
    assistant_name: full.assistant_name,
    font_pair: full.font_pair,
    sepay_pg_enabled: full.sepay_pg_enabled,
    sepay_env: full.sepay_env,
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const wantAdmin = searchParams.get('admin') === '1';
  const full = readSettingsFromDb();

  if (wantAdmin) {
    const user = await getCurrentUser();
    if (user?.role === 'admin') {
      return NextResponse.json({ settings: toMaskedAdminSettings(full) });
    }
  }

  return NextResponse.json({ settings: toPublicSettings(full) });
}

export async function PUT(req: Request) {
  try {
    const admin = await requireAdmin();
    const ip = getClientIp(req);
    const body = await req.json();
    const db = getDb();
    const before = readSettingsFromDb();

    const allowedKeys = [
      'bank_id',
      'bank_name',
      'bank_account_no',
      'bank_account_name',
      'zalo_phone',
      'hotline',
      'address',
      'assistant_name',
      'font_pair',
      'gemini_api_key',
      'payment_webhook_secret',
      'zalo_webhook_url',
      'zalo_oa_access_token',
      'zalo_admin_user_id',
      'sepay_env',
      'sepay_merchant_id',
      'sepay_secret_key',
    ];

    const encryptedSet = new Set<string>(ENCRYPTED_SETTING_KEYS);
    const maskedBrowserSet = new Set<string>(MASKED_BROWSER_KEYS);

    const upsert = db.prepare(
      'INSERT INTO shop_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );

    const changedKeys: string[] = [];

    db.exec('BEGIN');
    try {
      for (const k of allowedKeys) {
        if (body[k] !== undefined) {
          const rawVal = String(body[k]).trim();
          // Keep existing encrypted token untouched if browser returned masked bullets
          if (maskedBrowserSet.has(k) && isMaskedSecretInput(rawVal)) {
            continue;
          }
          const prevVal = String((before as unknown as Record<string, unknown>)[k] ?? '');
          if (rawVal !== prevVal) {
            changedKeys.push(k);
          }
          const toStore = encryptedSet.has(k) ? encryptField(rawVal) : rawVal;
          upsert.run(k, toStore);
        }
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    const after = readSettingsFromDb();
    const bankChanged =
      before.bank_account_no !== after.bank_account_no || before.bank_id !== after.bank_id;

    if (changedKeys.length > 0) {
      recordSecurityAudit({
        actorId: admin.id,
        actorEmail: admin.email,
        action: bankChanged ? 'CHANGE_BANK_QR_ACCOUNT' : 'UPDATE_SHOP_SETTINGS',
        severity: bankChanged ? 'critical' : 'warning',
        ip,
        details: bankChanged
          ? `Đổi TK nhận QR từ ${before.bank_id} ${before.bank_account_no} sang ${after.bank_id} ${after.bank_account_no} (Các mục sửa: ${changedKeys.join(', ')})`
          : `Cập nhật cấu hình hệ thống: ${changedKeys.join(', ')}`,
      });

      if (bankChanged) {
        await sendZaloSecurityAlert(
          'Thay đổi Số tài khoản Ngân hàng nhận VietQR',
          `• Quản trị viên: ${admin.email} (IP: ${ip})\n• TK cũ: ${before.bank_id} - ${before.bank_account_no}\n• TK mới: ${after.bank_id} - ${after.bank_account_no} (${after.bank_account_name})`
        );
      }
    }

    return NextResponse.json({ settings: toMaskedAdminSettings(after) });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Chỉ Admin mới có quyền chỉnh cấu hình.' }, { status: 403 });
    }
    console.error('PUT /api/settings error:', err);
    return NextResponse.json({ error: 'Không thể lưu cấu hình.' }, { status: 500 });
  }
}
