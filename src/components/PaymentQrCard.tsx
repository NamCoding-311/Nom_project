'use client';

import React, { useState } from 'react';
import type { PublicShopSettings } from '@/lib/types';
import { formatVnd, useStore } from '@/context/StoreContext';
import { Copy, Check, QrCode, MessageCircle, ShieldCheck, ExternalLink, Loader2 } from 'lucide-react';

export function cleanDigits(str: string): string {
  return (str || '').replace(/[^0-9]/g, '');
}

export function buildZaloUrl(phone: string): string {
  const digits = cleanDigits(phone) || '0946772668';
  return `https://zalo.me/${digits}`;
}

export function PaymentQrCard({
  settings,
  amount,
  orderCode,
  orderId,
  compact = false,
}: {
  settings: PublicShopSettings;
  amount: number;
  orderCode: string;
  orderId?: number;
  compact?: boolean;
}) {
  const { showToast } = useStore();
  const [fallbackQr, setFallbackQr] = useState(false);
  const [copiedField, setCopiedField] = useState<string>('');
  const [launchingSepay, setLaunchingSepay] = useState(false);

  const handlePayViaSepayGateway = async () => {
    setLaunchingSepay(true);
    try {
      const res = await fetch('/api/sepay/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId, order_code: orderCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Chưa cấu hình cổng SePay PG.', 'error');
        setLaunchingSepay(false);
        return;
      }

      // Build and submit the exact HTML POST form required by sepay-pg-node
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = data.checkoutUrl;
      form.style.display = 'none';

      for (const [key, val] of Object.entries(data.fields || {})) {
        if (val === undefined || val === null) continue;
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = String(val);
        form.appendChild(input);
      }

      document.body.appendChild(form);
      form.submit();
    } catch {
      showToast('Lỗi kết nối khi mở cổng SePay.', 'error');
      setLaunchingSepay(false);
    }
  };

  const accNo = settings.bank_account_no.replace(/\s+/g, '');
  const transferContent = `${orderCode.replace(/[^a-zA-Z0-9]/g, ' ')} COM NOM`.trim();

  const vietQrUrl = `https://img.vietqr.io/image/${encodeURIComponent(
    settings.bank_id || 'MB'
  )}-${encodeURIComponent(accNo)}-compact2.png?amount=${Math.max(
    0,
    Math.round(amount)
  )}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(
    settings.bank_account_name || 'COM ME TRI NOM'
  )}`;

  const offlineFallbackUrl = `/api/qr?text=${encodeURIComponent(
    `NGAN HANG: ${settings.bank_name} | STK: ${accNo} | CHU TK: ${settings.bank_account_name} | SO TIEN: ${amount} VND | NOI DUNG: ${transferContent}`
  )}`;

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      showToast(`Đã sao chép ${label}!`);
      setTimeout(() => setCopiedField(''), 2000);
    } catch {
      showToast('Không thể sao chép tự động.', 'error');
    }
  };

  return (
    <div className="rounded-3xl bg-white border-2 border-[#2E6F40]/25 p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EDF2EA]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center">
            <QrCode className="w-4 h-4" />
          </div>
          <div className="text-left">
            <p className="text-xs font-bold text-[#18281C] uppercase tracking-wide">
              Quét Mã VietQR Napas 247
            </p>
            <p className="text-[11px] text-[#526657]">Tự động điền sẵn số tiền & nội dung</p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#ECFCCB] text-[#2E6F40] text-[11px] font-bold inline-flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Chính chủ</span>
        </span>
      </div>

      {/* QR Image */}
      <div className="flex flex-col items-center">
        <div className="p-3 rounded-2xl bg-[#FAF8F2] border border-[#DCE6D7]">
          <img
            src={fallbackQr ? offlineFallbackUrl : vietQrUrl}
            onError={() => setFallbackQr(true)}
            alt={`Mã QR thanh toán đơn ${orderCode}`}
            className={`${compact ? 'w-48 h-48' : 'w-56 h-56'} object-contain rounded-xl bg-white`}
          />
        </div>
        <p className="text-[11px] text-[#526657] mt-2 text-center">
          Mở ứng dụng Ngân hàng hoặc MoMo / ZaloPay bất kỳ để quét mã
        </p>
      </div>

      {/* Bank Details with 1-click Copy */}
      <div className="rounded-2xl bg-[#FAF8F2] border border-[#DCE6D7] p-3.5 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#526657]">Ngân hàng:</span>
          <span className="font-bold text-[#18281C] text-right">{settings.bank_name}</span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[#526657]">Chủ tài khoản:</span>
          <span className="font-bold text-[#18281C] uppercase text-right">
            {settings.bank_account_name}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[#526657]">Số tài khoản:</span>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[#2E6F40] text-sm">{accNo}</span>
            <button
              type="button"
              onClick={() => copyText('số tài khoản', accNo)}
              className="p-1 rounded-lg bg-white border border-[#DCE6D7] hover:border-[#2E6F40] text-[#18281C] cursor-pointer"
              title="Sao chép số tài khoản"
            >
              {copiedField === 'số tài khoản' ? (
                <Check className="w-3.5 h-3.5 text-[#2E6F40]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[#526657]">Số tiền:</span>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[#D97706] text-sm">{formatVnd(amount)}</span>
            <button
              type="button"
              onClick={() => copyText('số tiền', String(Math.round(amount)))}
              className="p-1 rounded-lg bg-white border border-[#DCE6D7] hover:border-[#2E6F40] text-[#18281C] cursor-pointer"
              title="Sao chép số tiền"
            >
              {copiedField === 'số tiền' ? (
                <Check className="w-3.5 h-3.5 text-[#2E6F40]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E5ECE1]">
          <span className="text-[#526657]">Nội dung CK:</span>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[#18281C] bg-[#ECFCCB] px-2 py-0.5 rounded-md">
              {transferContent}
            </span>
            <button
              type="button"
              onClick={() => copyText('nội dung chuyển khoản', transferContent)}
              className="p-1 rounded-lg bg-white border border-[#DCE6D7] hover:border-[#2E6F40] text-[#18281C] cursor-pointer"
              title="Sao chép nội dung"
            >
              {copiedField === 'nội dung chuyển khoản' ? (
                <Check className="w-3.5 h-3.5 text-[#2E6F40]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* SePay Payment Gateway Redirect Button (sepay-pg-node) */}
      {(orderId || orderCode !== 'NOM-TEST') && (
        <button
          type="button"
          disabled={launchingSepay}
          onClick={handlePayViaSepayGateway}
          className="w-full py-3 px-4 rounded-full bg-[#18281C] hover:bg-[#2E6F40] disabled:opacity-60 text-[#ECFCCB] text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
        >
          {launchingSepay ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ExternalLink className="w-4 h-4 text-[#84CC16]" />
          )}
          <span>
            {launchingSepay
              ? 'Đang chuyển sang cổng SePay...'
              : `Thanh toán qua Cổng SePay (${
                  settings.sepay_env === 'production' ? 'Chính thức' : 'Sandbox Test'
                })`}
          </span>
        </button>
      )}
    </div>
  );
}
