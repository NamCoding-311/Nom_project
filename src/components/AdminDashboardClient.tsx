'use client';

import React, { useState, useEffect, useCallback } from 'react';
import type {
  AdminShopSettings,
  Category,
  FontPairId,
  Order,
  OrderStatus,
  PaymentNotificationLog,
  PaymentStatus,
  Product,
  SecurityAuditLog,
  User,
} from '@/lib/types';
import { useStore, formatVnd } from '@/context/StoreContext';
import { PaymentQrCard } from '@/components/PaymentQrCard';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  Users,
  Plus,
  Pencil,
  Trash2,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertTriangle,
  X,
  Tag,
  ShieldCheck,
  RefreshCw,
  FileSpreadsheet,
  Download,
  Calendar,
  Settings,
  Save,
  QrCode,
  Banknote,
  Bell,
  Zap,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';

interface AdminStats {
  totalRevenue: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalCustomers: number;
  totalProducts: number;
  paidQrRevenue: number;
  unpaidQrRevenue: number;
  codRevenue: number;
  bankingCount: number;
  codCount: number;
  paidCount: number;
  verifyingCount: number;
  lowStockProducts: {
    id: number;
    name: string;
    stock: number;
    unit: string;
    image_url: string;
  }[];
  recentNotifications: PaymentNotificationLog[];
  recentSecurityLogs?: SecurityAuditLog[];
}

function maskPhoneUi(phone: string, hide: boolean): string {
  if (!phone) return 'Chưa cập nhật SĐT';
  if (!hide) return phone;
  if (phone.length < 7) return '•••••••';
  return `${phone.slice(0, 3)}••••${phone.slice(-3)}`;
}

function maskEmailUi(email: string, hide: boolean): string {
  if (!email || !hide) return email;
  const [local, domain] = email.split('@');
  if (!domain) return email;
  const head = local.slice(0, 2);
  return `${head}••••@${domain}`;
}

function maskAddressUi(address: string, hide: boolean): string {
  if (!address) return 'Chưa có địa chỉ';
  if (!hide) return address;
  const parts = address.split(',');
  if (parts.length >= 2) {
    return `••••, ${parts.slice(-2).join(',').trim()}`;
  }
  return `${address.slice(0, 4)}•••••••• (Đang che PII)`;
}

interface AdminUserRow extends User {
  order_count: number;
  total_spent: number;
}

const PRESET_IMAGES = [
  { label: 'Cốm tươi lá sen', url: '/images/products/com-tuoi.jpg' },
  { label: 'Bánh cốm Mễ Trì', url: '/images/products/banh-com.jpg' },
  { label: 'Chả cốm Ước Lễ', url: '/images/products/cha-com.jpg' },
  { label: 'Xôi cốm hạt sen', url: '/images/products/xoi-com.jpg' },
  { label: 'Mochi & Cốm Gen Z', url: '/images/products/mochi-com.jpg' },
  { label: 'Set quà biếu Thu', url: '/images/products/set-qua.jpg' },
];

const STATUS_OPTIONS: { value: OrderStatus; label: string; color: string }[] = [
  { value: 'pending', label: 'Chờ xác nhận', color: 'bg-[#FEF3C7] text-[#92400E]' },
  { value: 'confirmed', label: 'Bếp đang chuẩn bị', color: 'bg-blue-100 text-blue-800' },
  { value: 'shipping', label: 'Đang giao cốm', color: 'bg-purple-100 text-purple-800' },
  { value: 'completed', label: 'Hoàn thành', color: 'bg-[#ECFCCB] text-[#2E6F40]' },
  { value: 'cancelled', label: 'Đã hủy', color: 'bg-red-100 text-red-700' },
];

const EMPTY_FORM = {
  id: 0,
  name: '',
  category_id: '',
  short_desc: '',
  description: '',
  price: '95000',
  original_price: '',
  unit: 'Gói 300g',
  stock: '40',
  image_url: '/images/products/com-tuoi.jpg',
  badge: 'Mới ra mắt',
  shelf_life: '2 ngày (ngăn mát)',
  origin: 'Làng Cốm Mễ Trì, Hà Nội',
  is_featured: true,
  is_active: true,
};

const VIETQR_BANKS = [
  { id: 'MB', name: 'MBBank (Ngân hàng Quân Đội)' },
  { id: 'VCB', name: 'Vietcombank (Ngân hàng Ngoại Thương)' },
  { id: 'TCB', name: 'Techcombank (Ngân hàng Kỹ Thương)' },
  { id: 'ICB', name: 'VietinBank (Ngân hàng Công Thương)' },
  { id: 'BIDV', name: 'BIDV (Đầu Tư & Phát Triển VN)' },
  { id: 'VBA', name: 'Agribank (NN & PT Nông Thôn)' },
  { id: 'ACB', name: 'ACB (Ngân hàng Á Châu)' },
  { id: 'TPB', name: 'TPBank (Ngân hàng Tiên Phong)' },
  { id: 'VPB', name: 'VPBank (Việt Nam Thịnh Vượng)' },
  { id: 'STB', name: 'Sacombank (Sài Gòn Thương Tín)' },
];

export function AdminDashboardClient({ currentAdmin }: { currentAdmin: User }) {
  const { showToast, refreshSettings } = useStore();

  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'users' | 'settings'>(
    'overview'
  );
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [hideSensitivePii, setHideSensitivePii] = useState(true);

  // Order filter
  const [orderFilter, setOrderFilter] = useState<string>('all');
  const [payFilter, setPayFilter] = useState<'all' | 'banking' | 'cod' | 'paid' | 'unpaid'>('all');

  // Product modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingProduct, setSavingProduct] = useState(false);

  // Category quick create
  const [newCatName, setNewCatName] = useState('');
  const [addingCat, setAddingCat] = useState(false);

  // Shop Settings (VietQR + Zalo + AI)
  const [shopForm, setShopForm] = useState<AdminShopSettings>({
    bank_id: 'MB',
    bank_name: 'MBBank (Ngân hàng Quân Đội)',
    bank_account_no: '0946772668',
    bank_account_name: 'COM ME TRI NOM',
    zalo_phone: '0946772668',
    hotline: '0946 772 668',
    address: 'Làng Cốm Mễ Trì, Nam Từ Liêm, Hà Nội (Cơ sở gia truyền 20 năm)',
    assistant_name: 'Bé Cốm Nốm — Trợ lý Cốm Mễ Trì',
    gemini_api_key: '',
    has_gemini_key: false,
    payment_webhook_secret: '',
    zalo_webhook_url: '',
    zalo_oa_access_token: '',
    zalo_admin_user_id: '',
    sepay_env: 'sandbox',
    sepay_merchant_id: '',
    sepay_secret_key: '',
    sepay_pg_enabled: false,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Excel revenue export filters
  const [exportFrom, setExportFrom] = useState('');
  const [exportTo, setExportTo] = useState('');
  const [exportMode, setExportMode] = useState<'valid' | 'completed'>('valid');
  const [exportPreset, setExportPreset] = useState<'all' | 'today' | '7days' | 'month'>('all');
  const [exporting, setExporting] = useState(false);

  const toLocalDateStr = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const applyDatePreset = (preset: 'all' | 'today' | '7days' | 'month') => {
    setExportPreset(preset);
    const now = new Date();
    const today = toLocalDateStr(now);
    if (preset === 'all') {
      setExportFrom('');
      setExportTo('');
    } else if (preset === 'today') {
      setExportFrom(today);
      setExportTo(today);
    } else if (preset === '7days') {
      const past = new Date(now);
      past.setDate(now.getDate() - 6);
      setExportFrom(toLocalDateStr(past));
      setExportTo(today);
    } else if (preset === 'month') {
      const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      setExportFrom(toLocalDateStr(firstOfMonth));
      setExportTo(today);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (exportFrom) params.set('from', exportFrom);
      if (exportTo) params.set('to', exportTo);
      params.set('mode', exportMode);

      const res = await fetch(`/api/admin/export-revenue?${params.toString()}`, {
        cache: 'no-store',
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Không thể xuất file Excel doanh thu.', 'error');
        return;
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateSuffix =
        exportFrom && exportTo
          ? `${exportFrom}_den_${exportTo}`
          : toLocalDateStr(new Date());
      a.href = url;
      a.download = `Bao-cao-doanh-thu-Nom-Com-Me-Tri-${dateSuffix}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      showToast('Đã xuất file Excel báo cáo doanh thu (.xlsx) thành công!');
    } catch {
      showToast('Lỗi kết nối khi tải file Excel.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const loadAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, prodRes, catRes, ordRes, usrRes, setRes] = await Promise.all([
        fetch('/api/admin/stats', { cache: 'no-store' }),
        fetch('/api/products?all=1', { cache: 'no-store' }),
        fetch('/api/categories', { cache: 'no-store' }),
        fetch('/api/orders', { cache: 'no-store' }),
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/settings?admin=1', { cache: 'no-store' }),
      ]);

      if (statsRes.ok) setStats((await statsRes.json()).stats);
      if (prodRes.ok) setProducts((await prodRes.json()).products || []);
      if (catRes.ok) setCategories((await catRes.json()).categories || []);
      if (ordRes.ok) setOrders((await ordRes.json()).orders || []);
      if (usrRes.ok) setUsers((await usrRes.json()).users || []);
      if (setRes.ok) {
        const sData = await setRes.json();
        if (sData.settings) setShopForm(sData.settings);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const openCreateModal = () => {
    setForm({
      ...EMPTY_FORM,
      category_id: categories[0]?.id ? String(categories[0].id) : '',
    });
    setModalOpen(true);
  };

  const openEditModal = (p: Product) => {
    setForm({
      id: p.id,
      name: p.name,
      category_id: p.category_id ? String(p.category_id) : '',
      short_desc: p.short_desc,
      description: p.description,
      price: String(p.price),
      original_price: p.original_price ? String(p.original_price) : '',
      unit: p.unit,
      stock: String(p.stock),
      image_url: p.image_url,
      badge: p.badge || '',
      shelf_life: p.shelf_life || 'Trong ngày',
      origin: p.origin || 'Làng Cốm Mễ Trì, Hà Nội',
      is_featured: Boolean(p.is_featured),
      is_active: Boolean(p.is_active),
    });
    setModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const payload = {
        name: form.name,
        category_id: form.category_id ? Number(form.category_id) : null,
        short_desc: form.short_desc,
        description: form.description,
        price: Number(form.price),
        original_price: form.original_price ? Number(form.original_price) : null,
        unit: form.unit,
        stock: Number(form.stock),
        image_url: form.image_url,
        badge: form.badge,
        shelf_life: form.shelf_life,
        origin: form.origin,
        is_featured: form.is_featured,
        is_active: form.is_active,
      };

      const isEdit = form.id > 0;
      const res = await fetch(isEdit ? `/api/products/${form.id}` : '/api/products', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Không thể lưu món cốm.', 'error');
        return;
      }

      showToast(isEdit ? 'Đã cập nhật sản phẩm!' : 'Đã thêm món cốm mới!');
      setModalOpen(false);
      loadAllData();
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    const res = await fetch(`/api/products/${p.id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast(`Đã xóa món "${p.name}".`);
      loadAllData();
    } else {
      showToast('Không thể xóa sản phẩm.', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setAddingCat(true);
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCatName }),
      });
      const data = await res.json();
      if (res.ok) {
        setNewCatName('');
        showToast(`Đã thêm danh mục "${data.category.name}".`);
        loadAllData();
      } else {
        showToast(data.error || 'Không thể thêm danh mục.', 'error');
      }
    } finally {
      setAddingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    const res = await fetch(`/api/categories/${cat.id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast(`Đã xóa danh mục "${cat.name}".`);
      loadAllData();
    }
  };

  const handleOrderStatusChange = async (orderId: number, status: OrderStatus) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`Đã cập nhật trạng thái giao đơn #${data.order.order_code}.`);
      loadAllData();
    } else {
      showToast(data.error || 'Cập nhật thất bại.', 'error');
    }
  };

  const handlePaymentStatusChange = async (orderId: number, paymentStatus: PaymentStatus) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_status: paymentStatus }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(
        paymentStatus === 'paid'
          ? `Đơn #${data.order.order_code} đã được đánh dấu ĐÃ THANH TOÁN!`
          : `Đã cập nhật thanh toán đơn #${data.order.order_code}.`
      );
      loadAllData();
    } else {
      showToast(data.error || 'Không thể cập nhật thanh toán.', 'error');
    }
  };

  const handleSimulateBankWebhook = async (orderId: number) => {
    const res = await fetch('/api/webhooks/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ simulate_order_id: orderId }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(
        `Ngân hàng báo tiền về! Đơn #${data.order_code} -> ĐÃ THANH TOÁN & đã phát thông báo Zalo!`
      );
      loadAllData();
    } else {
      showToast(data.error || 'Không thể giả lập đối soát.', 'error');
    }
  };

  const handleToggleUserRole = async (u: AdminUserRow) => {
    const nextRole = u.role === 'admin' ? 'customer' : 'admin';
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: u.id, role: nextRole }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(
        `Đã chuyển tài khoản "${u.name}" sang quyền ${
          nextRole === 'admin' ? 'Admin' : 'Khách hàng'
        }.`
      );
      loadAllData();
    } else {
      showToast(data.error || 'Không thể đổi quyền.', 'error');
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== 'all' && o.status !== orderFilter) return false;
    if (payFilter === 'banking' && o.payment_method !== 'banking') return false;
    if (payFilter === 'cod' && o.payment_method !== 'cod') return false;
    if (payFilter === 'paid' && o.payment_status !== 'paid') return false;
    if (payFilter === 'unpaid' && o.payment_status === 'paid') return false;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="rounded-3xl bg-[#18281C] text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#84CC16]/20 text-[#ECFCCB] text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 text-[#84CC16]" />
            <span>Trung tâm Quản trị Cửa hàng Nốm</span>
          </div>
          <h1 className="font-serif-heading text-2xl sm:text-3xl font-bold">
            Bảng Điều Khiển Admin — {currentAdmin.name}
          </h1>
          <p className="text-xs sm:text-sm text-[#C4D6C1]">
            Quản lý thực đơn cốm tươi, tồn kho theo mẻ trong ngày, xử lý đơn đặt hàng và tài khoản
            thành viên.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setHideSensitivePii((v) => !v)}
            title="Chế độ chống lộ thông tin cá nhân khách hàng trên màn hình"
            className={`px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              hideSensitivePii
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-[#ECFCCB] border border-[#84CC16]/40'
                : 'bg-amber-500/25 hover:bg-amber-500/35 text-amber-200 border border-amber-400/50'
            }`}
          >
            {hideSensitivePii ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span>{hideSensitivePii ? 'Đang che SĐT/Địa chỉ' : 'Đang hiện SĐT/Địa chỉ'}</span>
          </button>
          <button
            type="button"
            onClick={loadAllData}
            className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportExcel}
            className="px-4 py-2.5 rounded-full bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{exporting ? 'Đang xuất Excel...' : 'Xuất Excel doanh thu'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('products');
              openCreateModal();
            }}
            className="px-4 py-2.5 rounded-full bg-[#84CC16] hover:bg-[#65A30D] text-[#18281C] hover:text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm món cốm</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Tổng quan doanh thu', icon: LayoutDashboard },
          { id: 'products', label: `Sản phẩm & Danh mục (${products.length})`, icon: Package },
          { id: 'orders', label: `Đơn đặt cốm (${orders.length})`, icon: ShoppingCart },
          { id: 'users', label: `Tài khoản (${users.length})`, icon: Users },
          { id: 'settings', label: 'Cấu hình QR, Zalo & AI', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-4 py-2.5 rounded-full text-sm font-semibold inline-flex items-center gap-2 transition-all cursor-pointer ${
                active
                  ? 'bg-[#2E6F40] text-white shadow-sm'
                  : 'bg-white text-[#526657] border border-[#DCE6D7] hover:text-[#18281C]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-8">
          {/* EXCEL REVENUE EXPORT PANEL */}
          <div className="rounded-3xl bg-white border border-[#DCE6D7] p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
                    Xuất Sổ Báo Cáo Doanh Thu Excel (.xlsx)
                  </h2>
                  <p className="text-xs sm:text-sm text-[#526657] mt-0.5">
                    File Excel gồm <strong>3 sheet chuẩn kế toán</strong>: Tổng quan & Doanh thu
                    theo ngày • Sổ chi tiết từng đơn đặt cốm • Sản lượng & Doanh thu theo từng món
                    cốm.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={exporting}
                onClick={handleExportExcel}
                className="px-6 py-3 rounded-full bg-[#2E6F40] hover:bg-[#235631] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>{exporting ? 'Đang tạo sổ Excel...' : 'Tải file Excel (.xlsx)'}</span>
              </button>
            </div>

            <div className="pt-3 border-t border-[#EDF2EA] grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              {/* Quick presets */}
              <div className="md:col-span-5 space-y-1.5">
                <span className="text-xs font-semibold text-[#526657] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#2E6F40]" />
                  <span>Chọn nhanh kỳ đối soát</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: 'Toàn bộ' },
                    { id: 'today', label: 'Hôm nay' },
                    { id: '7days', label: '7 ngày qua' },
                    { id: 'month', label: 'Tháng này' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyDatePreset(p.id as typeof exportPreset)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                        exportPreset === p.id
                          ? 'bg-[#18281C] text-[#ECFCCB] border-[#18281C]'
                          : 'bg-[#FAF8F2] text-[#526657] border-[#DCE6D7] hover:text-[#18281C]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom date range */}
              <div className="md:col-span-4 grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#526657] mb-1">
                    Từ ngày
                  </label>
                  <input
                    type="date"
                    value={exportFrom}
                    onChange={(e) => {
                      setExportFrom(e.target.value);
                      setExportPreset('all');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-xs font-medium text-[#18281C] focus:outline-none focus:border-[#2E6F40]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#526657] mb-1">
                    Đến ngày
                  </label>
                  <input
                    type="date"
                    value={exportTo}
                    onChange={(e) => {
                      setExportTo(e.target.value);
                      setExportPreset('all');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-xs font-medium text-[#18281C] focus:outline-none focus:border-[#2E6F40]"
                  />
                </div>
              </div>

              {/* Revenue counting mode */}
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-[#526657] mb-1">
                  Cách tính doanh thu
                </label>
                <select
                  value={exportMode}
                  onChange={(e) => setExportMode(e.target.value as 'valid' | 'completed')}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-xs font-semibold text-[#18281C] focus:outline-none focus:border-[#2E6F40] cursor-pointer"
                >
                  <option value="valid">Tất cả đơn hợp lệ (trừ đơn hủy)</option>
                  <option value="completed">Chỉ tính đơn Đã giao thành công</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="rounded-3xl bg-white border border-[#DCE6D7] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#526657]">Tổng doanh thu đơn</span>
                <div className="w-9 h-9 rounded-xl bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>
              <p className="font-serif-heading text-2xl font-bold text-[#2E6F40]">
                {formatVnd(stats?.totalRevenue || 0)}
              </p>
              <p className="text-xs text-[#526657]">
                Từ {stats?.totalOrders || 0} đơn hợp lệ ({stats?.paidCount || 0} đơn đã thu tiền)
              </p>
            </div>

            <div className="rounded-3xl bg-white border border-[#DCE6D7] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#526657]">Đã thu Chuyển khoản QR</span>
                <div className="w-9 h-9 rounded-xl bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center">
                  <QrCode className="w-5 h-5" />
                </div>
              </div>
              <p className="font-serif-heading text-2xl font-bold text-[#18281C]">
                {formatVnd(stats?.paidQrRevenue || 0)}
              </p>
              <p className="text-xs text-[#526657]">
                {stats?.bankingCount || 0} đơn chọn QR
                {stats?.verifyingCount
                  ? ` • ${stats.verifyingCount} đơn chờ check CK`
                  : stats?.unpaidQrRevenue
                  ? ` • Chờ quét ${formatVnd(stats.unpaidQrRevenue)}`
                  : ''}
              </p>
            </div>

            <div className="rounded-3xl bg-white border border-[#DCE6D7] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#526657]">Đơn Tiền mặt (COD)</span>
                <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center">
                  <Banknote className="w-5 h-5" />
                </div>
              </div>
              <p className="font-serif-heading text-2xl font-bold text-[#18281C]">
                {formatVnd(stats?.codRevenue || 0)}
              </p>
              <p className="text-xs text-[#526657]">
                {stats?.codCount || 0} đơn trả tiền mặt khi giao cốm
              </p>
            </div>

            <div className="rounded-3xl bg-white border border-[#DCE6D7] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#526657]">Đơn chờ bếp xử lý</span>
                <div className="w-9 h-9 rounded-xl bg-[#F1F5EE] text-[#18281C] flex items-center justify-center">
                  <Clock className="w-5 h-5" />
                </div>
              </div>
              <p className="font-serif-heading text-2xl font-bold text-[#18281C]">
                {stats?.pendingOrders || 0} đơn
              </p>
              <p className="text-xs text-[#526657]">
                Đã hoàn thành {stats?.completedOrders || 0} đơn • {stats?.totalCustomers || 0} khách
              </p>
            </div>
          </div>

          {/* Live Zalo Payment Notifications Feed */}
          {stats?.recentNotifications && stats.recentNotifications.length > 0 && (
            <div className="rounded-3xl bg-[#ECFCCB]/55 border border-[#CBE896] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#2E6F40]" />
                  <h2 className="font-serif-heading text-lg font-bold text-[#18281C]">
                    Thông báo Chuyển khoản thành công & Báo Zalo gần nhất
                  </h2>
                </div>
                <span className="text-xs font-semibold text-[#2E6F40]">Tự động cập nhật</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {stats.recentNotifications.slice(0, 4).map((n) => (
                  <div
                    key={n.id}
                    className="p-3.5 rounded-2xl bg-white border border-[#DCE6D7] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold text-[#2E6F40]">
                      <span>Đơn #{n.order_code} — ĐÃ NHẬN {formatVnd(n.amount)}</span>
                      <span className="text-[11px] text-[#526657] font-normal">{n.created_at}</span>
                    </div>
                    <p className="text-[#526657] whitespace-pre-line line-clamp-3">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Recent Orders */}
            <div className="lg:col-span-8 rounded-3xl bg-white border border-[#DCE6D7] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
                  Đơn đặt cốm gần đây
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('orders')}
                  className="text-xs font-bold text-[#2E6F40] hover:underline cursor-pointer"
                >
                  Xem tất cả đơn →
                </button>
              </div>

              <div className="space-y-3">
                {orders.slice(0, 5).map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FAF8F2] border border-[#DCE6D7]"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[#18281C]">
                          #{o.order_code} — {o.customer_name}
                        </p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            o.payment_method === 'banking'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-[#FEF3C7] text-[#92400E]'
                          }`}
                        >
                          {o.payment_method === 'banking' ? 'Chuyển khoản QR' : 'Tiền mặt COD'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            o.payment_status === 'paid'
                              ? 'bg-[#ECFCCB] text-[#2E6F40]'
                              : o.payment_status === 'verifying'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {o.payment_status === 'paid'
                            ? 'Đã thanh toán'
                            : o.payment_status === 'verifying'
                            ? 'Khách báo đã CK'
                            : 'Chưa thu tiền'}
                        </span>
                      </div>
                      <p className="text-xs text-[#526657] mt-0.5">
                        {maskPhoneUi(o.customer_phone, hideSensitivePii)} • {o.items?.length || 0} món • {o.created_at}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-[#2E6F40]">
                        {formatVnd(o.total_amount)}
                      </span>
                      <select
                        value={o.status}
                        onChange={(e) =>
                          handleOrderStatusChange(o.id, e.target.value as OrderStatus)
                        }
                        aria-label={`Trạng thái đơn ${o.order_code}`}
                        className="px-3 py-1.5 rounded-full text-xs font-bold border border-[#DCE6D7] bg-white cursor-pointer"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Low stock alert */}
            <div className="lg:col-span-4 rounded-3xl bg-white border border-[#DCE6D7] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#D97706]" />
                <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
                  Tồn kho mẻ hôm nay
                </h2>
              </div>

              {stats?.lowStockProducts && stats.lowStockProducts.length > 0 ? (
                <div className="space-y-3">
                  {stats.lowStockProducts.map((lp) => (
                    <div key={lp.id} className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={lp.image_url}
                          alt={lp.name}
                          className="w-10 h-10 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#18281C] truncate">{lp.name}</p>
                          <p className="text-[11px] text-[#526657]">{lp.unit}</p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-bold shrink-0">
                        Còn {lp.stock}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#526657]">
                  Tất cả các món cốm đều đang dồi dào số lượng (&gt; 15 phần).
                </p>
              )}
            </div>
          </div>

          {/* Data Breach Shield & Security Audit Log Panel */}
          <div className="rounded-3xl bg-white border border-[#DCE6D7] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-serif-heading text-lg font-bold text-[#18281C]">
                    Lá chắn Chống Lộ Dữ Liệu (Data Breach Shield) & Nhật ký Kiểm toán
                  </h2>
                  <p className="text-xs text-[#526657]">
                    Toàn bộ SĐT, địa chỉ giao hàng và khóa API được mã hóa AES-256-GCM trong SQLite; tự động báo Zalo khi xuất Excel hoặc đổi STK nhận QR.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-full bg-[#ECFCCB] text-[#2E6F40]">
                  AES-256-GCM Đang bật
                </span>
                <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">
                  Che khóa API ••••
                </span>
                <span className="px-2.5 py-1 rounded-full bg-purple-50 text-purple-700">
                  Chống CSRF &amp; Cache PII
                </span>
              </div>
            </div>

            {stats?.recentSecurityLogs && stats.recentSecurityLogs.length > 0 ? (
              <div className="space-y-2">
                {stats.recentSecurityLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#FAF8F2] border border-[#EDF2EA] text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] uppercase ${
                          log.severity === 'critical'
                            ? 'bg-red-100 text-red-700'
                            : log.severity === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#ECFCCB] text-[#2E6F40]'
                        }`}
                      >
                        {log.action}
                      </span>
                      <span className="font-semibold text-[#18281C]">{log.details}</span>
                    </div>
                    <span className="text-[11px] text-[#526657]">
                      {log.actor_email} {log.ip ? `(${log.ip})` : ''} • {log.created_at}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#526657] italic">
                Chưa phát sinh cảnh báo rủi ro hay trích xuất dữ liệu nhạy cảm nào.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCTS & CATEGORIES */}
      {tab === 'products' && (
        <div className="space-y-6">
          {/* Categories Management Strip */}
          <div className="rounded-3xl bg-white border border-[#DCE6D7] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#2E6F40]" />
                <h2 className="font-serif-heading text-lg font-bold text-[#18281C]">
                  Danh mục món cốm ({categories.length})
                </h2>
              </div>
              <form onSubmit={handleAddCategory} className="flex gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Tên danh mục mới..."
                  className="px-3.5 py-2 rounded-full bg-[#FAF8F2] border border-[#DCE6D7] text-xs focus:outline-none focus:border-[#2E6F40]"
                />
                <button
                  type="submit"
                  disabled={addingCat}
                  className="px-4 py-2 rounded-full bg-[#2E6F40] text-white text-xs font-semibold cursor-pointer hover:bg-[#235631]"
                >
                  + Thêm danh mục
                </button>
              </form>
            </div>

            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F1F5EE] border border-[#DCE6D7] text-xs font-semibold text-[#18281C]"
                >
                  <span>
                    {c.name} ({c.product_count ?? 0})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(c)}
                    title={`Xóa danh mục ${c.name}`}
                    className="text-[#526657] hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Products Table */}
          <div className="rounded-3xl bg-white border border-[#DCE6D7] overflow-hidden">
            <div className="p-5 border-b border-[#DCE6D7] flex items-center justify-between">
              <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
                Danh sách sản phẩm ({products.length})
              </h2>
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm món cốm mới</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F1F5EE] text-xs font-bold text-[#526657] uppercase">
                  <tr>
                    <th className="px-5 py-3.5">Món cốm</th>
                    <th className="px-4 py-3.5">Danh mục</th>
                    <th className="px-4 py-3.5">Giá bán</th>
                    <th className="px-4 py-3.5">Tồn kho</th>
                    <th className="px-4 py-3.5">Trạng thái</th>
                    <th className="px-5 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EA]">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAF8F2]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#F1F5EE]"
                          />
                          <div>
                            <p className="font-semibold text-[#18281C]">{p.name}</p>
                            <p className="text-xs text-[#526657]">
                              {p.unit} {p.badge ? `• ${p.badge}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#526657]">
                        {p.category_name || 'Chưa phân loại'}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-[#2E6F40]">
                        {formatVnd(p.price)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            p.stock <= 10
                              ? 'bg-red-50 text-red-700'
                              : 'bg-[#F1F5EE] text-[#18281C]'
                          }`}
                        >
                          {p.stock} phần
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            p.is_active
                              ? 'bg-[#ECFCCB] text-[#2E6F40]'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {p.is_active ? 'Đang mở bán' : 'Tạm ẩn'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            aria-label={`Sửa ${p.name}`}
                            className="p-2 rounded-xl bg-[#F1F5EE] hover:bg-[#ECFCCB] text-[#2E6F40] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p)}
                            aria-label={`Xóa ${p.name}`}
                            className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ORDERS MANAGEMENT */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setOrderFilter('all')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  orderFilter === 'all'
                    ? 'bg-[#18281C] text-white'
                    : 'bg-white border border-[#DCE6D7] text-[#526657]'
                }`}
              >
                Tất cả ({orders.length})
              </button>
              {STATUS_OPTIONS.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setOrderFilter(s.value)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                    orderFilter === s.value
                      ? 'bg-[#18281C] text-white'
                      : 'bg-white border border-[#DCE6D7] text-[#526657]'
                  }`}
                >
                  {s.label} ({orders.filter((o) => o.status === s.value).length})
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={exporting}
              onClick={handleExportExcel}
              className="px-4 py-2 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? 'Đang tạo Excel...' : 'Xuất sổ đơn & doanh thu (.xlsx)'}</span>
            </button>
          </div>

          {/* Secondary Filter Row: Filter by Cash (COD) vs QR Transfer & Paid vs Unpaid */}
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-white border border-[#DCE6D7]">
            <span className="text-xs font-bold text-[#526657] mr-1">Lọc theo thanh toán:</span>
            {[
              { id: 'all', label: 'Tất cả hình thức' },
              {
                id: 'banking',
                label: `Chuyển khoản QR (${orders.filter((o) => o.payment_method === 'banking').length})`,
              },
              {
                id: 'cod',
                label: `Tiền mặt COD (${orders.filter((o) => o.payment_method === 'cod').length})`,
              },
              {
                id: 'paid',
                label: `Đã thanh toán (${orders.filter((o) => o.payment_status === 'paid').length})`,
              },
              {
                id: 'unpaid',
                label: `Chưa thu / Chờ check (${
                  orders.filter((o) => o.payment_status !== 'paid' && o.status !== 'cancelled').length
                })`,
              },
            ].map((pf) => (
              <button
                key={pf.id}
                type="button"
                onClick={() => setPayFilter(pf.id as typeof payFilter)}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  payFilter === pf.id
                    ? 'bg-[#2E6F40] text-white'
                    : 'bg-[#FAF8F2] text-[#526657] border border-[#DCE6D7] hover:text-[#18281C]'
                }`}
              >
                {pf.label}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {filteredOrders.map((order) => (
              <div
                key={order.id}
                className="rounded-3xl bg-white border border-[#DCE6D7] p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-[#EDF2EA]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-base text-[#18281C]">
                        #{order.order_code}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          order.payment_method === 'banking'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
                        }`}
                      >
                        {order.payment_method === 'banking' ? (
                          <QrCode className="w-3.5 h-3.5" />
                        ) : (
                          <Banknote className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {order.payment_method === 'banking'
                            ? 'Chuyển khoản QR'
                            : 'Trả tiền mặt (COD)'}
                        </span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          order.payment_status === 'paid'
                            ? 'bg-[#ECFCCB] text-[#2E6F40] border border-[#CBE896]'
                            : order.payment_status === 'verifying'
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-gray-100 text-gray-700 border border-gray-200'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {order.payment_status === 'paid'
                            ? 'ĐÃ THANH TOÁN'
                            : order.payment_status === 'verifying'
                            ? 'KHÁCH BÁO ĐÃ CK - CHỜ CHECK'
                            : order.payment_method === 'cod'
                            ? 'CHỜ THU TIỀN MẶT'
                            : 'CHỜ QUÉT QR'}
                        </span>
                      </span>

                      <span className="text-xs text-[#526657]">{order.created_at}</span>
                    </div>
                    <p className="text-sm font-medium text-[#18281C]">
                      Khách nhận: <strong>{order.customer_name}</strong> •{' '}
                      {maskPhoneUi(order.customer_phone, hideSensitivePii)}
                    </p>
                    <p className="text-xs text-[#526657]">
                      Địa chỉ: {maskAddressUi(order.customer_address, hideSensitivePii)}
                      {order.paid_at ? ` • Thanh toán lúc: ${order.paid_at}` : ''}
                      {order.transaction_ref ? ` (${order.transaction_ref})` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {order.payment_status !== 'paid' && order.status !== 'cancelled' && (
                      <>
                        {order.payment_method === 'banking' && (
                          <button
                            type="button"
                            onClick={() => handleSimulateBankWebhook(order.id)}
                            title="Giả lập ngân hàng tự động báo tiền về & bắn Zalo"
                            className="px-3 py-2 rounded-full bg-[#0068FF]/10 hover:bg-[#0068FF] text-[#0068FF] hover:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>Test Tiền Về & Báo Zalo</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePaymentStatusChange(order.id, 'paid')}
                          className="px-3 py-2 rounded-full bg-[#ECFCCB] hover:bg-[#2E6F40] text-[#2E6F40] hover:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Xác nhận đã thu tiền</span>
                        </button>
                      </>
                    )}

                    <select
                      value={order.payment_status || 'unpaid'}
                      onChange={(e) =>
                        handlePaymentStatusChange(order.id, e.target.value as PaymentStatus)
                      }
                      aria-label={`Trạng thái thanh toán đơn ${order.order_code}`}
                      className="px-3 py-2 rounded-full text-xs font-bold border border-[#DCE6D7] bg-white text-[#18281C] cursor-pointer"
                    >
                      <option value="unpaid">Chưa thanh toán</option>
                      <option value="verifying">Chờ đối soát CK</option>
                      <option value="paid">Đã thanh toán</option>
                    </select>

                    <select
                      value={order.status}
                      onChange={(e) =>
                        handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                      }
                      aria-label={`Đổi trạng thái giao đơn ${order.order_code}`}
                      className="px-3.5 py-2 rounded-full text-xs font-bold border border-[#2E6F40] bg-[#FAF8F2] text-[#18281C] cursor-pointer"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {order.items?.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FAF8F2] border border-[#EDF2EA]"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={it.product_image}
                          alt={it.product_name}
                          className="w-10 h-10 rounded-lg object-cover"
                        />
                        <div>
                          <p className="text-xs font-bold text-[#18281C]">{it.product_name}</p>
                          <p className="text-[11px] text-[#526657]">
                            {it.unit} × {it.quantity}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#2E6F40]">
                        {formatVnd(it.price * it.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[#526657]">
                  <span>
                    Hình thức:{' '}
                    <strong>
                      {order.payment_method === 'banking'
                        ? 'Chuyển khoản VietQR'
                        : 'Trả tiền mặt khi nhận (COD)'}
                    </strong>{' '}
                    • Tình trạng tiền:{' '}
                    <strong
                      className={
                        order.payment_status === 'paid' ? 'text-[#2E6F40]' : 'text-[#D97706]'
                      }
                    >
                      {order.payment_status === 'paid'
                        ? 'Đã thu đủ tiền'
                        : order.payment_method === 'cod'
                        ? 'Shipper thu hộ tiền mặt'
                        : 'Chờ nhận chuyển khoản'}
                    </strong>
                    {order.note ? ` • Ghi chú: "${order.note}"` : ''}
                  </span>
                  <span className="text-base font-bold text-[#2E6F40]">
                    Tổng đơn: {formatVnd(order.total_amount)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: USERS & ROLES */}
      {tab === 'users' && (
        <div className="rounded-3xl bg-white border border-[#DCE6D7] overflow-hidden">
          <div className="p-5 border-b border-[#DCE6D7]">
            <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
              Quản lý Tài khoản Admin & Khách hàng ({users.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F1F5EE] text-xs font-bold text-[#526657] uppercase">
                <tr>
                  <th className="px-5 py-3.5">Thành viên</th>
                  <th className="px-4 py-3.5">Liên hệ</th>
                  <th className="px-4 py-3.5">Vai trò</th>
                  <th className="px-4 py-3.5">Đơn đã mua</th>
                  <th className="px-4 py-3.5">Tổng chi tiêu</th>
                  <th className="px-5 py-3.5 text-right">Phân quyền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EA]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAF8F2]">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#18281C]">{u.name}</p>
                      <p className="text-xs text-[#526657]">
                        {maskEmailUi(u.email, hideSensitivePii)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#526657]">
                      <p>{maskPhoneUi(u.phone, hideSensitivePii)}</p>
                      <p className="truncate max-w-[220px]">
                        {maskAddressUi(u.address, hideSensitivePii)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          u.role === 'admin'
                            ? 'bg-[#18281C] text-[#ECFCCB]'
                            : 'bg-[#ECFCCB] text-[#2E6F40]'
                        }`}
                      >
                        {u.role === 'admin' ? 'Admin' : 'Khách hàng'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold">{u.order_count} đơn</td>
                    <td className="px-4 py-3.5 font-bold text-[#2E6F40]">
                      {formatVnd(u.total_spent || 0)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {u.id === currentAdmin.id ? (
                        <span className="text-xs text-[#526657] italic">Đang đăng nhập</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleUserRole(u)}
                          className="px-3 py-1.5 rounded-full border border-[#DCE6D7] hover:border-[#2E6F40] text-xs font-semibold text-[#18281C] cursor-pointer"
                        >
                          {u.role === 'admin' ? 'Chuyển về Khách' : 'Cấp quyền Admin'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: SHOP SETTINGS (VIETQR + ZALO + AI ASSISTANT) */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingSettings(true);
              try {
                const res = await fetch('/api/settings', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(shopForm),
                });
                const data = await res.json();
                if (res.ok) {
                  setShopForm(data.settings);
                  await refreshSettings();
                  showToast('Đã cập nhật cấu hình Mã QR, Zalo & Trợ lý AI!');
                } else {
                  showToast(data.error || 'Lưu cấu hình thất bại.', 'error');
                }
              } finally {
                setSavingSettings(false);
              }
            }}
            className="lg:col-span-7 rounded-3xl bg-white border border-[#DCE6D7] p-6 space-y-5"
          >
            <div>
              <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
                1. Tài khoản nhận thanh toán Mã VietQR
              </h2>
              <p className="text-xs text-[#526657] mt-0.5">
                Thay số tài khoản thật của gia đình để mọi đơn khách đặt đều tự sinh mã QR vào đúng
                tài khoản này.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1">
                  Ngân hàng VietQR
                </label>
                <select
                  value={shopForm.bank_id}
                  onChange={(e) => {
                    const bankId = e.target.value;
                    const found = VIETQR_BANKS.find((b) => b.id === bankId);
                    setShopForm({
                      ...shopForm,
                      bank_id: bankId,
                      bank_name: found ? found.name : shopForm.bank_name,
                    });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                >
                  {VIETQR_BANKS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1">
                  Số tài khoản nhận tiền *
                </label>
                <input
                  type="text"
                  required
                  value={shopForm.bank_account_no}
                  onChange={(e) => setShopForm({ ...shopForm, bank_account_no: e.target.value })}
                  placeholder="0946772668"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm font-bold text-[#2E6F40]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18281C] mb-1">
                Tên chủ tài khoản (Không dấu, viết hoa) *
              </label>
              <input
                type="text"
                required
                value={shopForm.bank_account_name}
                onChange={(e) =>
                  setShopForm({ ...shopForm, bank_account_name: e.target.value.toUpperCase() })
                }
                placeholder="NGUYEN VAN A"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm uppercase"
              />
            </div>

            <div className="pt-3 border-t border-[#EDF2EA]">
              <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
                2. Số Zalo Hỗ Trợ & Địa Chỉ Lò Cốm Mễ Trì
              </h2>
              <p className="text-xs text-[#526657] mt-0.5">
                Toàn bộ nút "Chat Zalo", "Hỗ trợ Zalo" và câu trả lời của Trợ lý AI đều tự trỏ về số
                Zalo này.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1">
                  Số điện thoại Zalo hỗ trợ *
                </label>
                <input
                  type="tel"
                  required
                  value={shopForm.zalo_phone}
                  onChange={(e) =>
                    setShopForm({
                      ...shopForm,
                      zalo_phone: e.target.value,
                      hotline: e.target.value,
                    })
                  }
                  placeholder="0946772668"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm font-bold text-[#0068FF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1">
                  Tên hiển thị Trợ lý AI
                </label>
                <input
                  type="text"
                  value={shopForm.assistant_name}
                  onChange={(e) => setShopForm({ ...shopForm, assistant_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18281C] mb-1">
                Địa chỉ cửa hàng / Lò cốm gia đình
              </label>
              <input
                type="text"
                value={shopForm.address}
                onChange={(e) => setShopForm({ ...shopForm, address: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
              />
            </div>

            <div className="pt-3 border-t border-[#EDF2EA] space-y-3">
              <div className="p-4 rounded-2xl bg-[#ECFCCB]/50 border border-[#CBE896] space-y-3">
                <div>
                  <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
                    3. Cổng Thanh Toán SePay Payment Gateway (sepay-pg-node)
                  </h2>
                  <p className="text-xs text-[#526657] mt-0.5 leading-relaxed">
                    Dán <strong>Merchant ID</strong> và <strong>Secret Key</strong> bạn lấy từ{' '}
                    <code>my.sepay.vn</code> (mục Cổng thanh toán / Sandbox) vào đây để dùng trực
                    tiếp nút <strong>&quot;Thanh toán qua Cổng SePay&quot;</strong> ngay trên{' '}
                    <code>localhost:3000</code>!
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#18281C] mb-1">
                      Môi trường SePay
                    </label>
                    <select
                      value={shopForm.sepay_env || 'sandbox'}
                      onChange={(e) =>
                        setShopForm({
                          ...shopForm,
                          sepay_env: e.target.value === 'production' ? 'production' : 'sandbox',
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#DCE6D7] text-sm font-semibold"
                    >
                      <option value="sandbox">Sandbox (Test thử)</option>
                      <option value="production">Production (Chạy thật)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18281C] mb-1">
                      SePay Merchant ID
                    </label>
                    <input
                      type="text"
                      value={shopForm.sepay_merchant_id || ''}
                      onChange={(e) =>
                        setShopForm({ ...shopForm, sepay_merchant_id: e.target.value })
                      }
                      placeholder="YOUR_MERCHANT_ID"
                      className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#DCE6D7] text-sm font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18281C] mb-1">
                      SePay Secret Key
                    </label>
                    <input
                      type="password"
                      value={shopForm.sepay_secret_key || ''}
                      onChange={(e) =>
                        setShopForm({ ...shopForm, sepay_secret_key: e.target.value })
                      }
                      placeholder="YOUR_MERCHANT_SECRET_KEY"
                      className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#DCE6D7] text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <h2 className="font-serif-heading text-xl font-bold text-[#18281C]">
                  4. Tự Động Check Chuyển Khoản Ngân Hàng & Báo Về Zalo
                </h2>
                <p className="text-xs text-[#526657] mt-0.5 leading-relaxed">
                  <strong>Cách miễn phí dễ nhất cho Zalo cá nhân:</strong> Mở Zalo trên điện thoại →
                  tìm Mini App <strong>&quot;Zalo Bot Creator&quot;</strong> → bấm Tạo Bot (VD:{' '}
                  <em>Bot Tiệm Cốm Nốm</em>) → copy mã <strong>Bot Token</strong> dán vào ô bên dưới,
                  bấm nút <strong>&quot;Tự lấy Chat ID &amp; Bắn tin thử&quot;</strong> rồi lấy điện
                  thoại nhắn chữ <em>&quot;hi&quot;</em> vào con Bot vừa tạo!
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#18281C] mb-1">
                    Zalo Bot Token (Từ Mini App &quot;Zalo Bot Creator&quot;)
                  </label>
                  <input
                    type="password"
                    value={shopForm.zalo_oa_access_token}
                    onChange={(e) =>
                      setShopForm({ ...shopForm, zalo_oa_access_token: e.target.value })
                    }
                    placeholder="VD: 123456789:abc-xyz..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#18281C] mb-1">
                    Mã Zalo Chat ID (Mã định danh, không điền tên chữ)
                  </label>
                  <input
                    type="text"
                    value={shopForm.zalo_admin_user_id}
                    onChange={(e) =>
                      setShopForm({ ...shopForm, zalo_admin_user_id: e.target.value })
                    }
                    placeholder="Bấm nút bên dưới để tự lấy mã..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={async () => {
                    showToast(
                      'Đang dò tin nhắn... Hãy mở Zalo nhắn chữ "hi" vào Bot của bạn ngay!'
                    );
                    const res = await fetch('/api/admin/zalo-bot-test', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        bot_token: shopForm.zalo_oa_access_token,
                        chat_id: shopForm.zalo_admin_user_id,
                        action: 'detect_and_test',
                      }),
                    });
                    const data = await res.json();
                    if (res.ok) {
                      setShopForm((prev) => ({ ...prev, zalo_admin_user_id: data.chat_id }));
                      showToast(data.message);
                    } else {
                      showToast(data.error || 'Không thể kết nối Zalo Bot.', 'error');
                    }
                  }}
                  className="px-4 py-2.5 rounded-full bg-[#0068FF] hover:bg-[#0054CC] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Tự lấy Chat ID &amp; Bắn tin nhắn thử về Zalo của tôi</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-[#18281C] mb-1">
                    Khóa bảo mật Bank Webhook (Giữ nguyên để dùng với SePay)
                  </label>
                  <input
                    type="text"
                    value={shopForm.payment_webhook_secret}
                    onChange={(e) =>
                      setShopForm({ ...shopForm, payment_webhook_secret: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18281C] mb-1">
                    Webhook phụ (Make / n8n — Bỏ trống nếu đã dùng Zalo Bot trên)
                  </label>
                  <input
                    type="url"
                    value={shopForm.zalo_webhook_url}
                    onChange={(e) =>
                      setShopForm({ ...shopForm, zalo_webhook_url: e.target.value })
                    }
                    placeholder="Không bắt buộc (để trống)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  />
                </div>
              </div>
            </div>
            
            <div className="pt-3 border-t border-[#EDF2EA] space-y-2">
              <label className="block text-xs font-semibold text-[#18281C]">
                6. Gemini API Key cho Trợ lý AI (Tùy chọn nâng cao)
              </label>
              <p className="text-xs text-[#526657]">
                Ngay cả khi để trống, <strong>Trợ lý AI Cốm Nốm</strong> đã hoạt động sẵn 100% bằng
                bộ máy tư vấn & khóa chủ đề quảng cáo nội bộ. Nếu điền Gemini API Key, trợ lý sẽ kết
                hợp thêm mô hình <code>gemini-4-hydrogen</code> với cùng luật khóa chặt chủ đề cốm.
              </p>
              <input
                type="password"
                value={shopForm.gemini_api_key}
                onChange={(e) => setShopForm({ ...shopForm, gemini_api_key: e.target.value })}
                placeholder="AIzaSy... (Không bắt buộc)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full py-3.5 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Đang lưu cấu hình...' : 'Lưu cấu hình QR, Zalo & AI'}</span>
            </button>
          </form>

          {/* Live QR Preview in Admin */}
          <div className="lg:col-span-5 space-y-3">
            <div className="px-2">
              <h3 className="font-serif-heading text-lg font-bold text-[#18281C]">
                Xem trước thẻ Mã QR khách sẽ thấy
              </h3>
              <p className="text-xs text-[#526657]">
                Ví dụ đơn mẫu 135.000đ — Bạn có thể đưa điện thoại quét thử để kiểm tra đúng tên chủ
                tài khoản trước khi lưu.
              </p>
            </div>
            <PaymentQrCard
              settings={shopForm}
              amount={135000}
              orderCode="NOM-TEST"
            />
          </div>
        </div>
      )}

      {/* ADD / EDIT PRODUCT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 bg-[#18281C]/55 backdrop-blur-xs"
          />
          <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white border border-[#DCE6D7] shadow-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-heading text-2xl font-bold text-[#18281C]">
                {form.id > 0 ? 'Chỉnh sửa món cốm' : 'Thêm món cốm mới'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-full hover:bg-[#F1F5EE] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Tên món cốm *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Cốm Non Mễ Trì..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Danh mục</label>
                  <select
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  >
                    <option value="">-- Chọn danh mục --</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Giá bán (VNĐ) *</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Giá gốc (nếu giảm)</label>
                  <input
                    type="number"
                    value={form.original_price}
                    onChange={(e) => setForm({ ...form, original_price: e.target.value })}
                    placeholder="150000"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Quy cách</label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="Gói 500g"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tồn kho</label>
                  <input
                    type="number"
                    min={0}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Hình ảnh món cốm (chọn nhanh ảnh mẫu hoặc dán URL)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {PRESET_IMAGES.map((img) => (
                    <button
                      key={img.url}
                      type="button"
                      onClick={() => setForm({ ...form, image_url: img.url })}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                        form.image_url === img.url
                          ? 'bg-[#2E6F40] text-white border-[#2E6F40]'
                          : 'bg-[#FAF8F2] text-[#526657] border-[#DCE6D7]'
                      }`}
                    >
                      {img.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Mô tả ngắn *</label>
                <input
                  type="text"
                  required
                  value={form.short_desc}
                  onChange={(e) => setForm({ ...form, short_desc: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Mô tả chi tiết</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nhãn nổi bật (Badge)</label>
                  <input
                    type="text"
                    value={form.badge}
                    onChange={(e) => setForm({ ...form, badge: e.target.value })}
                    placeholder="Bán chạy / Ít ngọt"
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Bảo quản</label>
                  <input
                    type="text"
                    value={form.shelf_life}
                    onChange={(e) => setForm({ ...form, shelf_life: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Nguồn gốc</label>
                  <input
                    type="text"
                    value={form.origin}
                    onChange={(e) => setForm({ ...form, origin: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_featured}
                    onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                    className="w-4 h-4 accent-[#2E6F40]"
                  />
                  <span>Đưa lên đầu thực đơn (Nổi bật)</span>
                </label>

                <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="w-4 h-4 accent-[#2E6F40]"
                  />
                  <span>Đang mở bán cho khách</span>
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EDF2EA]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2.5 rounded-full border border-[#DCE6D7] text-sm font-semibold text-[#526657] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-6 py-2.5 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white text-sm font-semibold cursor-pointer"
                >
                  {savingProduct ? 'Đang lưu...' : 'Lưu sản phẩm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
