'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Product, PublicShopSettings, User } from '@/lib/types';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface CartItem {
  product_id: number;
  name: string;
  slug: string;
  price: number;
  unit: string;
  image_url: string;
  stock: number;
  quantity: number;
}

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error';
}

interface StoreContextValue {
  user: User | null;
  loadingUser: boolean;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
  logout: () => Promise<void>;
  settings: PublicShopSettings;
  refreshSettings: () => Promise<void>;
  cart: CartItem[];
  cartCount: number;
  cartTotal: number;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  addToCart: (product: Product, qty?: number) => void;
  updateCartQty: (productId: number, qty: number) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

const CART_KEY = 'nom_hanoi_cart_v1';

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(amount) + 'đ';
}

const DEFAULT_PUBLIC_SETTINGS: PublicShopSettings = {
  bank_id: 'MB',
  bank_name: 'MBBank (Ngân hàng Quân Đội)',
  bank_account_no: '0946772668',
  bank_account_name: 'COM ME TRI NOM',
  zalo_phone: '0946772668',
  hotline: '0946 772 668',
  address: 'Làng Cốm Mễ Trì, Nam Từ Liêm, Hà Nội (Cơ sở gia truyền 20 năm)',
  assistant_name: 'Bé Cốm Nốm — Trợ lý Cốm Mễ Trì',
  font_pair: 'fraunces-jakarta',
};

export function StoreProvider({
  children,
  initialUser,
  initialSettings,
}: {
  children: React.ReactNode;
  initialUser: User | null;
  initialSettings?: PublicShopSettings;
}) {
  const [user, setUser] = useState<User | null>(initialUser);
  const [settings, setSettings] = useState<PublicShopSettings>(
    initialSettings || DEFAULT_PUBLIC_SETTINGS
  );
  const [loadingUser, setLoadingUser] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CART_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // ignore storage errors
    } finally {
      setCartHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!cartHydrated) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart, cartHydrated]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.dataset.fontPair = settings.font_pair || 'fraunces-jakarta';
    }
  }, [settings.font_pair]);

  const refreshUser = useCallback(async () => {
    setLoadingUser(true);
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const data = await res.json();
      setUser(data.user || null);
    } catch {
      // ignore
    } finally {
      setLoadingUser(false);
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings(data.settings);
      }
    } catch {
      // ignore
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    showToast('Đã đăng xuất khỏi tài khoản.');
  }, [showToast]);

  const addToCart = useCallback(
    (product: Product, qty = 1) => {
      if (product.stock <= 0) {
        showToast('Món cốm này vừa hết mẻ hôm nay.', 'error');
        return;
      }
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.product_id === product.id);
        if (idx >= 0) {
          const nextQty = Math.min(product.stock, prev[idx].quantity + qty);
          const updated = [...prev];
          updated[idx] = { ...updated[idx], quantity: nextQty, stock: product.stock, price: product.price };
          return updated;
        }
        return [
          ...prev,
          {
            product_id: product.id,
            name: product.name,
            slug: product.slug,
            price: product.price,
            unit: product.unit,
            image_url: product.image_url,
            stock: product.stock,
            quantity: Math.min(product.stock, qty),
          },
        ];
      });
      showToast(`Đã thêm "${product.name}" vào giỏ cốm!`);
    },
    [showToast]
  );

  const updateCartQty = useCallback((productId: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product_id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.product_id === productId ? { ...i, quantity: Math.min(i.stock, qty) } : i
      )
    );
  }, []);

  const removeFromCart = useCallback((productId: number) => {
    setCart((prev) => prev.filter((i) => i.product_id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <StoreContext.Provider
      value={{
        user,
        loadingUser,
        refreshUser,
        setUser,
        logout,
        settings,
        refreshSettings,
        cart,
        cartCount,
        cartTotal,
        cartOpen,
        setCartOpen,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        showToast,
      }}
    >
      {children}

      {/* Floating Toast Container */}
      <div className="fixed top-20 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3.5 rounded-2xl shadow-lg border backdrop-blur-md transition-all duration-300 ${
              t.type === 'error'
                ? 'bg-red-50/95 border-red-200 text-red-900'
                : 'bg-[#18281C]/95 border-[#2E6F40] text-[#FAF8F2]'
            }`}
          >
            {t.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#84CC16] shrink-0" />
            )}
            <p className="text-sm font-medium leading-snug flex-1">{t.message}</p>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              aria-label="Đóng thông báo"
              className="opacity-70 hover:opacity-100 cursor-pointer p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
