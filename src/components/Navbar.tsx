'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import { buildZaloUrl, cleanDigits } from '@/components/PaymentQrCard';
import {
  ShoppingBag,
  User as UserIcon,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Leaf,
  Sparkles,
  MessageCircle,
  ChevronDown,
  Package,
} from 'lucide-react';

function formatPhoneDisplay(raw: string): string {
  const d = cleanDigits(raw);
  if (d.length === 10) {
    return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  }
  return raw;
}

export function Navbar() {
  const { user, settings, logout, cartCount, setCartOpen } = useStore();
  const pathname = usePathname();
  const router = useRouter();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    await logout();
    if (pathname.startsWith('/admin') || pathname.startsWith('/tai-khoan')) {
      router.push('/');
    }
    router.refresh();
  };

  const zaloHref = buildZaloUrl(settings.zalo_phone);
  const displayPhone = formatPhoneDisplay(settings.zalo_phone);

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F2]/92 backdrop-blur-md border-b border-[#DCE6D7]/90">
      {/* Slim Top Announcement Bar */}
      <div className="bg-[#18281C] text-[#ECFCCB] text-[11px] sm:text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-8 flex items-center justify-between gap-4">
          <p className="flex items-center gap-1.5 font-medium truncate">
            <Sparkles className="w-3.5 h-3.5 text-[#84CC16] shrink-0" aria-hidden="true" />
            <span className="truncate">
              Cốm Mễ Trì gia truyền 20 năm • Giã tay mới mỗi sáng • Giao nhanh 2h Hà Nội
            </span>
          </p>

          <div className="hidden sm:flex items-center gap-4 shrink-0 whitespace-nowrap">
            <span className="text-[#B9CCB2]">Freeship đơn từ 300k</span>
            <span className="text-[#35523C]">|</span>
            <a
              href={zaloHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#ECFCCB] hover:text-white font-semibold transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#84CC16]" />
              <span>Zalo: {displayPhone}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Single-Row Navigation Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Left: Compact Brand Lockup (Never wraps) */}
        <Link
          href="/"
          className="flex items-center gap-2.5 shrink-0 group focus-visible:outline-2 focus-visible:outline-[#2E6F40] rounded-xl"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2E6F40] to-[#65A30D] flex items-center justify-center text-white shadow-xs group-hover:scale-105 transition-transform">
            <Leaf className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="flex flex-col whitespace-nowrap">
            <span className="font-serif-heading text-xl sm:text-2xl font-bold tracking-tight text-[#18281C] leading-none">
              Nốm
            </span>
            <span className="text-[11px] font-medium text-[#526657] leading-tight mt-0.5">
              Cốm Mễ Trì • 20 năm
            </span>
          </div>
        </Link>

        {/* Center: Clean Segmented Pill Menu */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center bg-[#F1F5EE]/90 border border-[#DCE6D7] rounded-full p-1 gap-0.5"
        >
          <Link
            href="/#thuc-don"
            className="px-3.5 py-1.5 rounded-full text-[13px] font-semibold text-[#18281C] hover:bg-white hover:text-[#2E6F40] hover:shadow-2xs transition-all whitespace-nowrap"
          >
            Thực đơn
          </Link>
          <Link
            href="/#qua-bieu"
            className="px-3.5 py-1.5 rounded-full text-[13px] font-semibold text-[#18281C] hover:bg-white hover:text-[#2E6F40] hover:shadow-2xs transition-all whitespace-nowrap"
          >
            Set Quà Thu
          </Link>
          <Link
            href="/#cau-chuyen"
            className="px-3.5 py-1.5 rounded-full text-[13px] font-semibold text-[#18281C] hover:bg-white hover:text-[#2E6F40] hover:shadow-2xs transition-all whitespace-nowrap"
          >
            Chuyện Mễ Trì
          </Link>
          <a
            href={zaloHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-1.5 rounded-full text-[13px] font-semibold text-[#0068FF] hover:bg-white hover:shadow-2xs inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hỗ trợ Zalo</span>
          </a>
        </nav>

        {/* Right: Tidy Action Cluster */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Quick 1-word Admin Switcher if Admin */}
          {user?.role === 'admin' && (
            <Link
              href="/admin"
              className={`hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                pathname.startsWith('/admin')
                  ? 'bg-[#18281C] text-[#ECFCCB] shadow-xs'
                  : 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Quản trị</span>
            </Link>
          )}

          {/* Compact Cart Pill */}
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`Mở giỏ hàng (${cartCount} món)`}
            className="inline-flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-full bg-white border border-[#DCE6D7] hover:border-[#2E6F40] text-[#18281C] shadow-2xs transition-all cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4 text-[#2E6F40]" aria-hidden="true" />
            <span className="hidden sm:inline text-xs font-bold">Giỏ cốm</span>
            <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#65A30D] text-white text-[11px] font-bold inline-flex items-center justify-center">
              {cartCount}
            </span>
          </button>

          {/* Consolidated User Dropdown / Guest Auth */}
          {user ? (
            <div ref={dropdownRef} className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                aria-expanded={userMenuOpen}
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-white hover:bg-[#F1F5EE] border border-[#DCE6D7] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="w-7 h-7 rounded-full bg-[#2E6F40] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="text-xs font-semibold text-[#18281C] max-w-[105px] truncate">
                  {user.name}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#526657] transition-transform ${
                    userMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-[#DCE6D7] shadow-xl p-1.5 z-50">
                  <div className="px-3 py-2.5 border-b border-[#EDF2EA]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#18281C] truncate">{user.name}</p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          user.role === 'admin'
                            ? 'bg-[#FEF3C7] text-[#92400E]'
                            : 'bg-[#ECFCCB] text-[#2E6F40]'
                        }`}
                      >
                        {user.role === 'admin' ? 'Admin' : 'Khách'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#526657] truncate mt-0.5">{user.email}</p>
                  </div>

                  <div className="py-1 space-y-0.5">
                    {user.role === 'admin' && (
                      <Link
                        href="/admin"
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#18281C] hover:bg-[#F1F5EE] transition-colors"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#D97706]" />
                        <span>Bảng điều khiển Admin</span>
                      </Link>
                    )}

                    <Link
                      href="/tai-khoan"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#18281C] hover:bg-[#F1F5EE] transition-colors"
                    >
                      <Package className="w-4 h-4 text-[#2E6F40]" />
                      <span>Đơn hàng & Hồ sơ cá nhân</span>
                    </Link>

                    <a
                      href={zaloHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#0068FF] hover:bg-[#0068FF]/8 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Zalo hỗ trợ ({displayPhone})</span>
                    </a>
                  </div>

                  <div className="pt-1 border-t border-[#EDF2EA]">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5 whitespace-nowrap">
              <Link
                href="/dang-nhap"
                className="px-3.5 py-2 rounded-full text-xs font-semibold text-[#18281C] hover:bg-[#F1F5EE] transition-colors"
              >
                Đăng nhập
              </Link>
              <Link
                href="/dang-ky"
                className="px-4 py-2 rounded-full text-xs font-bold bg-[#2E6F40] hover:bg-[#235631] text-white shadow-2xs transition-colors"
              >
                Đăng ký
              </Link>
            </div>
          )}

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Mở menu điều hướng"
            className="md:hidden p-2 rounded-xl border border-[#DCE6D7] bg-white text-[#18281C] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#DCE6D7] bg-[#FAF8F2] px-4 py-4 space-y-3">
          <div className="flex flex-col gap-1">
            <Link
              href="/#thuc-don"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2.5 rounded-xl text-sm font-semibold text-[#18281C] hover:bg-[#ECFCCB]/60"
            >
              Thực đơn Cốm Mễ Trì
            </Link>
            <Link
              href="/#qua-bieu"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2.5 rounded-xl text-sm font-semibold text-[#18281C] hover:bg-[#ECFCCB]/60"
            >
              Set Quà Thu
            </Link>
            <Link
              href="/#cau-chuyen"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2.5 rounded-xl text-sm font-semibold text-[#18281C] hover:bg-[#ECFCCB]/60"
            >
              Chuyện Cốm Mễ Trì 20 Năm
            </Link>
            <a
              href={zaloHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2.5 rounded-xl text-sm font-semibold text-[#0068FF] hover:bg-[#0068FF]/10 inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat Zalo ({displayPhone})</span>
            </a>
          </div>

          <div className="pt-2 border-t border-[#DCE6D7]">
            {user ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-[#DCE6D7]">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserIcon className="w-4 h-4 text-[#2E6F40] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18281C] truncate">{user.name}</p>
                      <p className="text-xs text-[#526657]">
                        {user.role === 'admin' ? 'Quản trị viên (Admin)' : 'Khách hàng'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-xs font-semibold text-red-600 px-3 py-1.5 rounded-lg bg-red-50 cursor-pointer shrink-0"
                  >
                    Đăng xuất
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/tai-khoan"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-center py-2.5 rounded-xl text-xs font-bold bg-[#F1F5EE] text-[#18281C]"
                  >
                    Đơn hàng & Hồ sơ
                  </Link>
                  {user.role === 'admin' && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-center py-2.5 rounded-xl text-xs font-bold bg-[#18281C] text-[#ECFCCB]"
                    >
                      Trang Admin
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/dang-nhap"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center py-2.5 rounded-xl text-sm font-semibold border border-[#DCE6D7] bg-white text-[#18281C]"
                >
                  Đăng nhập
                </Link>
                <Link
                  href="/dang-ky"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center py-2.5 rounded-xl text-sm font-semibold bg-[#2E6F40] text-white"
                >
                  Đăng ký
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
