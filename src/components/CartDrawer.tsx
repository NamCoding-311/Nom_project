'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStore, formatVnd } from '@/context/StoreContext';
import { PaymentQrCard, buildZaloUrl } from '@/components/PaymentQrCard';
import type { PaymentStatus } from '@/lib/types';
import {
  X,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  ArrowRight,
  Truck,
  QrCode,
  Banknote,
  Lock,
  CheckCircle2,
  MessageCircle,
  Loader2,
} from 'lucide-react';

const FREE_SHIP_THRESHOLD = 300000; // Free shipping for orders >= 300,000 VND

export function CartDrawer() {
  const {
    user,
    settings,
    cart,
    cartCount,
    cartTotal,
    cartOpen,
    setCartOpen,
    updateCartQty,
    removeFromCart,
    clearCart,
    showToast,
  } = useStore();

  const router = useRouter();
  const [step, setStep] = useState<'cart' | 'checkout' | 'qr-pay' | 'cod-done'>('cart');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'banking' | 'cod'>('banking');
  const [submitting, setSubmitting] = useState(false);

  const [createdOrderId, setCreatedOrderId] = useState<number>(0);
  const [createdOrderCode, setCreatedOrderCode] = useState('');
  const [createdOrderAmount, setCreatedOrderAmount] = useState(0);
  const [livePaymentStatus, setLivePaymentStatus] = useState<PaymentStatus>('unpaid');
  const [reportingTransfer, setReportingTransfer] = useState(false);

  useEffect(() => {
    if (user) {
      setCustomerName((prev) => prev || user.name || '');
      setCustomerPhone((prev) => prev || user.phone || '');
      setCustomerAddress((prev) => prev || user.address || '');
    }
  }, [user]);

  useEffect(() => {
    if (!cartOpen && (step === 'qr-pay' || step === 'cod-done')) {
      setStep('cart');
    }
  }, [cartOpen, step]);

  // Real-time auto-polling while customer is on QR screen: flips to PAID automatically when bank webhook fires!
  useEffect(() => {
    if (!cartOpen || step !== 'qr-pay' || !createdOrderId || livePaymentStatus === 'paid') {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${createdOrderId}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.order?.payment_status === 'paid') {
            setLivePaymentStatus('paid');
            showToast(`Đã nhận chuyển khoản đơn #${data.order.order_code} thành công!`);
          } else if (data.order?.payment_status === 'verifying') {
            setLivePaymentStatus('verifying');
          }
        }
      } catch {
        // ignore network hiccup
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [cartOpen, step, createdOrderId, livePaymentStatus, showToast]);

  if (!cartOpen) return null;

  const shippingFee = cartTotal >= FREE_SHIP_THRESHOLD || cartTotal === 0 ? 0 : 50000;
  const finalTotal = cartTotal + shippingFee;
  const progressPct = Math.min(100, Math.round((cartTotal / FREE_SHIP_THRESHOLD) * 100));

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Vui lòng đăng nhập để đặt món cốm.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_address: customerAddress,
          note,
          payment_method: paymentMethod,
          items: cart.map((i) => ({ product_id: i.product_id, quantity: i.quantity })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Đặt hàng không thành công.', 'error');
        return;
      }

      setCreatedOrderId(data.order.id);
      setCreatedOrderCode(data.order.order_code);
      setCreatedOrderAmount(data.order.total_amount);
      setLivePaymentStatus(data.order.payment_status || 'unpaid');
      clearCart();
      setNote('');

      if (paymentMethod === 'banking') {
        setStep('qr-pay');
        showToast(`Đã tạo đơn ${data.order.order_code} — Mời bạn quét mã QR thanh toán!`);
      } else {
        setStep('cod-done');
        showToast(`Đặt đơn tiền mặt (COD) ${data.order.order_code} thành công!`);
      }
      router.refresh();
    } catch {
      showToast('Lỗi kết nối máy chủ khi đặt đơn.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportTransferred = async () => {
    if (!createdOrderId) return;
    setReportingTransfer(true);
    try {
      const res = await fetch(`/api/orders/${createdOrderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_status: 'verifying' }),
      });
      if (res.ok) {
        setLivePaymentStatus((prev) => (prev === 'paid' ? 'paid' : 'verifying'));
        const slipText = `Mình vừa chuyển khoản đơn #${createdOrderCode} (${formatVnd(
          createdOrderAmount
        )}) tại tiệm Cốm Nốm, nhờ shop kiểm tra giúp nhé!`;
        try {
          await navigator.clipboard.writeText(slipText);
        } catch {
          // ignore clipboard error
        }
        showToast(
          `Đã báo đơn trên hệ thống & sao chép nội dung để gửi Zalo ${settings.zalo_phone}!`
        );
        window.open(buildZaloUrl(settings.zalo_phone), '_blank', 'noopener,noreferrer');
      }
    } finally {
      setReportingTransfer(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={() => setCartOpen(false)}
        className="fixed inset-0 bg-[#18281C]/45 backdrop-blur-xs transition-opacity"
      />

      {/* Drawer Panel */}
      <aside
        aria-label="Giỏ hàng Nốm"
        className="relative z-10 w-full max-w-md bg-[#FAF8F2] h-full shadow-2xl flex flex-col border-l border-[#DCE6D7]"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-[#DCE6D7] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center">
              {step === 'qr-pay' ? (
                <QrCode className="w-5 h-5" />
              ) : (
                <ShoppingBag className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="font-serif-heading text-lg font-bold text-[#18281C]">
                {step === 'cart'
                  ? `Giỏ Cốm Của Bạn (${cartCount})`
                  : step === 'checkout'
                  ? 'Thông Tin & Hình Thức Trả'
                  : step === 'qr-pay'
                  ? 'Quét Mã QR Thanh Toán'
                  : 'Đặt Đơn COD Thành Công'}
              </h2>
              <p className="text-xs text-[#526657]">Cốm Mễ Trì gia truyền 20 năm</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Đóng giỏ hàng"
            className="p-2 rounded-full hover:bg-[#F1F5EE] text-[#526657] hover:text-[#18281C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {step === 'cod-done' ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h3 className="font-serif-heading text-2xl font-bold text-[#18281C]">
              Đã ghi nhận đơn Tiền mặt (COD)!
            </h3>
            <p className="text-sm text-[#526657] max-w-xs leading-relaxed">
              Mã đơn <strong>#{createdOrderCode}</strong> — Bạn sẽ thanh toán{' '}
              <strong className="text-[#2E6F40]">{formatVnd(createdOrderAmount)}</strong> tiền mặt
              khi nhận cốm tươi tại nhà.
            </p>
            <div className="flex flex-col w-full gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  setStep('cart');
                  router.push('/tai-khoan');
                }}
                className="w-full py-3 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white font-semibold text-sm cursor-pointer transition-colors"
              >
                Theo dõi đơn hàng của tôi
              </button>
              <a
                href={buildZaloUrl(settings.zalo_phone)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 rounded-full bg-[#0068FF]/10 text-[#0068FF] font-bold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Nhắn Zalo cửa hàng ({settings.zalo_phone})</span>
              </a>
            </div>
          </div>
        ) : step === 'qr-pay' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {livePaymentStatus === 'paid' ? (
              <div className="p-6 rounded-3xl bg-[#ECFCCB] border-2 border-[#2E6F40] text-center space-y-3">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#2E6F40] text-white flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="font-serif-heading text-2xl font-bold text-[#18281C]">
                  Chuyển khoản thành công!
                </h3>
                <p className="text-xs sm:text-sm text-[#235631] leading-relaxed">
                  Hệ thống đã tự động xác nhận nhận đủ{' '}
                  <strong>{formatVnd(createdOrderAmount)}</strong> cho đơn{' '}
                  <strong>#{createdOrderCode}</strong> và báo về Zalo của bếp Nốm!
                </p>
              </div>
            ) : (
              <>
                <div className="p-3.5 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 text-xs text-[#92400E]">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      {livePaymentStatus === 'verifying'
                        ? `Đơn #${createdOrderCode}: Đã ghi nhận báo chuyển khoản — Đang đối soát...`
                        : `Đơn #${createdOrderCode}: Đang chờ nhận chuyển khoản tự động...`}
                    </span>
                  </div>
                </div>

                <PaymentQrCard
                  settings={settings}
                  amount={createdOrderAmount}
                  orderCode={createdOrderCode}
                  orderId={createdOrderId}
                />
              </>
            )}

            <div className="flex flex-col gap-2 pt-1">
              {livePaymentStatus === 'unpaid' && (
                <button
                  type="button"
                  disabled={reportingTransfer}
                  onClick={handleReportTransferred}
                  className="w-full py-3 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white font-semibold text-sm cursor-pointer transition-colors"
                >
                  {reportingTransfer
                    ? 'Đang mở Zalo thông báo...'
                    : `Tôi đã chuyển khoản • Báo về Zalo (${settings.zalo_phone})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  setStep('cart');
                  router.push('/tai-khoan');
                }}
                className="w-full py-2.5 rounded-full bg-white border border-[#DCE6D7] text-[#18281C] font-semibold text-xs cursor-pointer hover:bg-[#F1F5EE]"
              >
                Xem trạng thái trong Đơn hàng của tôi
              </button>
            </div>
          </div>
        ) : cart.length === 0 ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-[#F1F5EE] text-[#526657] flex items-center justify-center">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <div>
              <p className="font-serif-heading text-xl font-semibold text-[#18281C]">
                Giỏ cốm đang trống
              </p>
              <p className="text-sm text-[#526657] mt-1">
                Hãy chọn vài gói cốm non Mễ Trì, bánh cốm ít ngọt hoặc mochi cốm nhé!
              </p>
            </div>
            <div className="flex flex-col gap-2.5 w-full max-w-xs">
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="px-6 py-2.5 rounded-full bg-[#2E6F40] text-white text-sm font-semibold hover:bg-[#235631] cursor-pointer transition-colors"
              >
                Xem thực đơn ngay
              </button>
              <a
                href={buildZaloUrl(settings.zalo_phone)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-6 py-2.5 rounded-full bg-[#0068FF]/10 text-[#0068FF] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#0068FF]/15"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Tư vấn đặt sỉ / quà biếu qua Zalo</span>
              </a>
            </div>
          </div>
        ) : step === 'cart' ? (
          <>
            {/* Free shipping bar */}
            <div className="px-6 py-3 bg-[#F1F5EE] border-b border-[#DCE6D7]">
              <div className="flex items-center justify-between text-xs font-medium text-[#18281C] mb-1.5">
                <span className="flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#2E6F40]" />
                  {cartTotal >= FREE_SHIP_THRESHOLD ? (
                    <span className="text-[#2E6F40] font-semibold">
                      Đơn của bạn được Miễn phí giao nhanh!
                    </span>
                  ) : (
                    <span>
                      Thêm <strong>{formatVnd(FREE_SHIP_THRESHOLD - cartTotal)}</strong> để Freeship
                    </span>
                  )}
                </span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#DCE6D7] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#2E6F40] to-[#65A30D] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Cart Items */}
            <div className="flex-1 overflow-y-auto p-6 space-y-3.5">
              {cart.map((item) => (
                <div
                  key={item.product_id}
                  className="flex gap-3.5 p-3 rounded-2xl bg-white border border-[#DCE6D7] shadow-2xs"
                >
                  <img
                    src={item.image_url}
                    alt={item.name}
                    className="w-20 h-20 rounded-xl object-cover shrink-0 bg-[#F1F5EE]"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-[#18281C] line-clamp-1">
                          {item.name}
                        </h4>
                        <p className="text-xs text-[#526657]">{item.unit}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.product_id)}
                        aria-label={`Xóa ${item.name}`}
                        className="text-[#526657] hover:text-red-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between mt-2">
                      <div className="inline-flex items-center rounded-full border border-[#DCE6D7] bg-[#FAF8F2]">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product_id, item.quantity - 1)}
                          aria-label="Giảm số lượng"
                          className="p-1.5 text-[#18281C] hover:text-[#2E6F40] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-bold text-[#18281C]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.product_id, item.quantity + 1)}
                          aria-label="Tăng số lượng"
                          className="p-1.5 text-[#18281C] hover:text-[#2E6F40] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-bold text-[#2E6F40]">
                        {formatVnd(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer Totals */}
            <div className="p-6 bg-white border-t border-[#DCE6D7] space-y-4">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-[#526657]">
                  <span>Tạm tính</span>
                  <span>{formatVnd(cartTotal)}</span>
                </div>
                <div className="flex justify-between text-[#526657]">
                  <span>Phí giao cốm nội thành</span>
                  <span>{shippingFee === 0 ? 'Miễn phí' : formatVnd(shippingFee)}</span>
                </div>
                <div className="flex justify-between text-base font-bold text-[#18281C] pt-2 border-t border-[#DCE6D7]">
                  <span>Tổng thanh toán</span>
                  <span className="text-[#2E6F40]">{formatVnd(finalTotal)}</span>
                </div>
              </div>

              {user ? (
                <button
                  type="button"
                  onClick={() => setStep('checkout')}
                  className="w-full py-3.5 px-5 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                >
                  <span>Tiến hành đặt cốm</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-[#FEF3C7] text-[#92400E] text-xs font-medium">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Vui lòng đăng nhập tài khoản Khách hàng để đặt cốm.</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/dang-nhap"
                      onClick={() => setCartOpen(false)}
                      className="py-3 rounded-full text-center bg-[#2E6F40] hover:bg-[#235631] text-white font-semibold text-sm transition-colors"
                    >
                      Đăng nhập
                    </Link>
                    <Link
                      href="/dang-ky"
                      onClick={() => setCartOpen(false)}
                      className="py-3 rounded-full text-center bg-[#F1F5EE] hover:bg-[#E2ECE0] text-[#18281C] font-semibold text-sm transition-colors"
                    >
                      Đăng ký mới
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          /* Checkout Form: Explicit Choice between VietQR vs Cash (COD) */
          <form onSubmit={handlePlaceOrder} className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <span className="block text-xs font-semibold text-[#18281C] mb-2">
                  Chọn hình thức thanh toán *
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('banking')}
                    className={`p-3 rounded-2xl border text-left space-y-1 cursor-pointer transition-all ${
                      paymentMethod === 'banking'
                        ? 'border-[#2E6F40] bg-[#ECFCCB]/60 ring-1 ring-[#2E6F40]'
                        : 'border-[#DCE6D7] bg-white text-[#526657]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#18281C]">
                      <QrCode className="w-4 h-4 text-[#2E6F40] shrink-0" />
                      <span>Chuyển khoản QR</span>
                    </div>
                    <p className="text-[11px] text-[#526657]">
                      Quét mã VietQR tự động xác nhận đơn
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cod')}
                    className={`p-3 rounded-2xl border text-left space-y-1 cursor-pointer transition-all ${
                      paymentMethod === 'cod'
                        ? 'border-[#2E6F40] bg-[#ECFCCB]/60 ring-1 ring-[#2E6F40]'
                        : 'border-[#DCE6D7] bg-white text-[#526657]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#18281C]">
                      <Banknote className="w-4 h-4 text-[#D97706] shrink-0" />
                      <span>Tiền mặt (COD)</span>
                    </div>
                    <p className="text-[11px] text-[#526657]">
                      Thanh toán tiền mặt khi nhận cốm
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                  Người nhận cốm *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nguyễn Thu Hà"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#DCE6D7] text-sm focus:outline-none focus:border-[#2E6F40]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                  Số điện thoại / Zalo nhận hàng *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0988 123 456"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#DCE6D7] text-sm focus:outline-none focus:border-[#2E6F40]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                  Địa chỉ giao cốm *
                </label>
                <textarea
                  rows={2}
                  required
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Số nhà, đường, phường/quận, Hà Nội..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#DCE6D7] text-sm focus:outline-none focus:border-[#2E6F40]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                  Lời nhắn / Ghi chú viết thiệp quà biếu
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Giao trước 10h sáng, kèm thiệp chúc..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#DCE6D7] text-sm focus:outline-none focus:border-[#2E6F40]"
                />
              </div>
            </div>

            <div className="p-6 bg-white border-t border-[#DCE6D7] space-y-3">
              <div className="flex justify-between items-center text-sm font-bold text-[#18281C]">
                <span>
                  {paymentMethod === 'banking' ? 'Số tiền quét QR' : 'Số tiền thu hộ COD'} (
                  {cartCount} món)
                </span>
                <span className="text-lg text-[#2E6F40]">{formatVnd(finalTotal)}</span>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3 rounded-full border border-[#DCE6D7] text-sm font-semibold text-[#526657] hover:bg-[#F1F5EE] cursor-pointer"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 px-5 rounded-full bg-[#2E6F40] hover:bg-[#235631] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {paymentMethod === 'banking' ? (
                    <>
                      <QrCode className="w-4 h-4" />
                      <span>{submitting ? 'Đang tạo mã QR...' : 'Tạo đơn & Hiện mã QR'}</span>
                    </>
                  ) : (
                    <>
                      <Banknote className="w-4 h-4" />
                      <span>{submitting ? 'Đang tạo đơn...' : 'Xác nhận đặt Tiền mặt'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </aside>
    </div>
  );
}
