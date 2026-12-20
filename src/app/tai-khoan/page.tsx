'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStore, formatVnd } from '@/context/StoreContext';
import { PaymentQrCard, buildZaloUrl } from '@/components/PaymentQrCard';
import type { Order, OrderStatus } from '@/lib/types';
import {
  Package,
  User as UserIcon,
  MapPin,
  Phone,
  Save,
  Clock,
  CheckCircle2,
  Truck,
  XCircle,
  ShoppingBag,
  QrCode,
  MessageCircle,
  X,
} from 'lucide-react';

const STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  pending: {
    label: 'Chờ xác nhận',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
    icon: Clock,
  },
  confirmed: {
    label: 'Bếp đang chuẩn bị',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    icon: Package,
  },
  shipping: {
    label: 'Đang giao cốm',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    icon: Truck,
  },
  completed: {
    label: 'Đã giao thành công',
    badgeClass: 'bg-[#ECFCCB] text-[#2E6F40] border-[#CBE896]',
    icon: CheckCircle2,
  },
  cancelled: {
    label: 'Đã hủy',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    icon: XCircle,
  },
};

export default function CustomerAccountPage() {
  const { user, setUser, settings, showToast } = useStore();
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [qrModalOrder, setQrModalOrder] = useState<Order | null>(null);
  const [sepayBanner, setSepayBanner] = useState<{ status: string; order: string } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const st = sp.get('sepay');
      const ord = sp.get('order') || '';
      if (st) {
        setSepayBanner({ status: st, order: ord });
      }
    }
  }, []);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const fetchOrders = useCallback(async () => {
    setLoadingOrders(true);
    try {
      const res = await fetch('/api/orders', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      router.push('/dang-nhap');
      return;
    }
    setName(user.name || '');
    setPhone(user.phone || '');
    setAddress(user.address || '');
    fetchOrders();
  }, [user, router, fetchOrders]);

  if (!user) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/auth/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, address }),
      });
      const data = await res.json();
      if (res.ok) {
        setUser(data.user);
        showToast('Đã lưu thông tin tài khoản!');
      } else {
        showToast(data.error || 'Không thể lưu thông tin.', 'error');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelOrder = async (orderId: number, code: string) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'cancelled' }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`Đã hủy đơn ${code}.`);
      fetchOrders();
    } else {
      showToast(data.error || 'Không thể hủy đơn.', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {sepayBanner && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
            sepayBanner.status === 'paid'
              ? 'bg-[#ECFCCB] border-[#2E6F40] text-[#18281C]'
              : 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>
              {sepayBanner.status === 'paid'
                ? `Thanh toán qua Cổng SePay thành công! Đơn #${sepayBanner.order} đã tự động chuyển sang ĐÃ THANH TOÁN.`
                : `Phiên thanh toán SePay cho đơn #${sepayBanner.order} đã dừng (${sepayBanner.status}). Bạn có thể bấm "Hiện mã QR" bên dưới để thanh toán lại.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSepayBanner(null)}
            className="p-1 rounded-full hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-[#65A30D]">
          Không gian cá nhân
        </span>
        <h1 className="font-serif-heading text-3xl sm:text-4xl font-bold text-[#18281C] mt-1">
          Xin chào, {user.name}
        </h1>
        <p className="text-sm text-[#526657] mt-1">
          Quản lý địa chỉ nhận cốm và theo dõi lịch sử các đơn hàng của bạn tại Nốm.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Profile Form */}
        <section className="lg:col-span-4 rounded-3xl bg-white border border-[#DCE6D7] p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#2E6F40] text-white font-bold text-lg flex items-center justify-center">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
                Thông tin nhận hàng
              </h2>
              <p className="text-xs text-[#526657]">{user.email}</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#18281C] mb-1.5">Họ và tên</label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:border-[#2E6F40]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                Số điện thoại
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0988 123 456"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:border-[#2E6F40]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                Địa chỉ giao cốm mặc định
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#526657] absolute left-3.5 top-3" />
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Số nhà, phố, quận, Hà Nội"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:border-[#2E6F40]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-3 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{savingProfile ? 'Đang lưu...' : 'Lưu thông tin'}</span>
            </button>
          </form>
        </section>

        {/* Order History */}
        <section className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-heading text-2xl font-bold text-[#18281C]">
              Lịch sử đơn đặt cốm ({orders.length})
            </h2>
            <Link
              href="/#thuc-don"
              className="text-sm font-semibold text-[#2E6F40] hover:underline inline-flex items-center gap-1"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Đặt thêm món mới</span>
            </Link>
          </div>

          {loadingOrders ? (
            <div className="rounded-3xl bg-white border border-[#DCE6D7] p-10 text-center text-sm text-[#526657]">
              Đang tải lịch sử đơn hàng...
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-3xl bg-white border border-[#DCE6D7] p-10 text-center space-y-3">
              <p className="font-serif-heading text-xl font-semibold text-[#18281C]">
                Bạn chưa có đơn cốm nào
              </p>
              <p className="text-sm text-[#526657]">
                Hãy ghé thực đơn để chọn gói cốm non Mễ Trì gia truyền hoặc bánh cốm đầu tiên nhé!
              </p>
              <Link
                href="/#thuc-don"
                className="inline-block px-6 py-2.5 rounded-full bg-[#2E6F40] text-white text-sm font-semibold"
              >
                Khám phá thực đơn
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const meta = STATUS_META[order.status] || STATUS_META.pending;
                const StatusIcon = meta.icon;

                return (
                  <div
                    key={order.id}
                    className="rounded-3xl bg-white border border-[#DCE6D7] p-5 sm:p-6 space-y-4 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EDF2EA]">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-bold text-base text-[#18281C]">
                            #{order.order_code}
                          </span>
                          <span className="text-xs text-[#526657]">{order.created_at}</span>
                        </div>
                        <p className="text-xs text-[#526657] mt-0.5">
                          Giao tới: {order.customer_name} ({order.customer_phone}) —{' '}
                          {order.customer_address}
                        </p>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${meta.badgeClass}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    {/* Items */}
                    <div className="space-y-2.5">
                      {order.items?.map((it) => (
                        <div key={it.id} className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={it.product_image}
                              alt={it.product_name}
                              className="w-12 h-12 rounded-xl object-cover bg-[#F1F5EE]"
                            />
                            <div>
                              <p className="text-sm font-semibold text-[#18281C]">
                                {it.product_name}
                              </p>
                              <p className="text-xs text-[#526657]">
                                {it.unit} × {it.quantity}
                              </p>
                            </div>
                          </div>
                          <span className="text-sm font-semibold text-[#18281C]">
                            {formatVnd(it.price * it.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {order.note && (
                      <p className="text-xs text-[#526657] bg-[#FAF8F2] px-3 py-2 rounded-xl">
                        <strong>Ghi chú:</strong> {order.note}
                      </p>
                    )}

                    <div className="pt-3 border-t border-[#EDF2EA] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#526657]">
                        <span>
                          Hình thức:{' '}
                          <strong>
                            {order.payment_method === 'banking'
                              ? 'Chuyển khoản VietQR'
                              : 'Tiền mặt (COD)'}
                          </strong>
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            order.payment_status === 'paid'
                              ? 'bg-[#ECFCCB] text-[#2E6F40]'
                              : order.payment_status === 'verifying'
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {order.payment_status === 'paid'
                            ? 'Đã thanh toán'
                            : order.payment_status === 'verifying'
                            ? 'Chờ đối soát CK'
                            : order.payment_method === 'cod'
                            ? 'Thu tiền khi giao'
                            : 'Chờ quét QR'}
                        </span>
                        <a
                          href={buildZaloUrl(settings.zalo_phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0068FF]/10 text-[#0068FF] font-semibold hover:bg-[#0068FF]/20"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Hỗ trợ Zalo</span>
                        </a>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {order.payment_method === 'banking' &&
                          order.payment_status !== 'paid' &&
                          order.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => setQrModalOrder(order)}
                              className="px-3.5 py-1.5 rounded-full bg-[#ECFCCB] text-[#2E6F40] hover:bg-[#D9F99D] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Hiện mã QR</span>
                            </button>
                          )}
                        {order.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order.id, order.order_code)}
                            className="px-3.5 py-1.5 rounded-full border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                          >
                            Hủy đơn
                          </button>
                        )}
                        <span className="text-base font-bold text-[#2E6F40]">
                          Tổng: {formatVnd(order.total_amount)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Re-open Order QR Payment Modal */}
      {qrModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setQrModalOrder(null)}
            className="fixed inset-0 bg-[#18281C]/55 backdrop-blur-xs"
          />
          <div className="relative z-10 w-full max-w-md rounded-3xl bg-[#FAF8F2] border border-[#DCE6D7] shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-heading text-xl font-bold text-[#18281C]">
                Thanh toán đơn #{qrModalOrder.order_code}
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOrder(null)}
                className="p-2 rounded-full hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <PaymentQrCard
              settings={settings}
              amount={qrModalOrder.total_amount}
              orderCode={qrModalOrder.order_code}
              orderId={qrModalOrder.id}
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
}
