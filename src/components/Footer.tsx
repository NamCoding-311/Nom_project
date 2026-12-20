'use client';

import React from 'react';
import Link from 'next/link';
import { useStore } from '@/context/StoreContext';
import { buildZaloUrl } from '@/components/PaymentQrCard';
import { Leaf, MapPin, Phone, Clock, ShieldCheck, MessageCircle } from 'lucide-react';

export function Footer() {
  const { settings } = useStore();
  const zaloHref = buildZaloUrl(settings.zalo_phone);

  return (
    <footer className="bg-[#18281C] text-[#E6EFE4] mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#65A30D] to-[#2E6F40] flex items-center justify-center text-white">
                <Leaf className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <span className="font-serif-heading text-2xl font-bold text-white block leading-none">
                  Nốm
                </span>
                <span className="text-xs text-[#A9C2A5]">Cốm Mễ Trì gia truyền 20 năm</span>
              </div>
            </div>
            <p className="text-sm text-[#C4D6C1] leading-relaxed max-w-md">
              Hơn 20 năm giữ lửa nghề cốm gia truyền tại làng cốm Mễ Trì — từ mẻ cốm non giã tay mỗi
              sớm đến bánh cốm ít ngọt, chả cốm và mochi cốm tươi trẻ, Nốm gìn giữ vị thu Hà Nội bằng
              sự tử tế của nghề nhà.
            </p>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#243B2A] text-[#ECFCCB] text-xs font-medium">
              <ShieldCheck className="w-4 h-4 text-[#84CC16]" aria-hidden="true" />
              <span>100% Màu xanh tự nhiên từ lúa nếp non • Không chất bảo quản</span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="font-serif-heading text-lg font-semibold text-white">Khám phá</h3>
            <ul className="space-y-2 text-sm text-[#C4D6C1]">
              <li>
                <Link href="/#thuc-don" className="hover:text-[#84CC16] transition-colors">
                  Thực đơn Cốm tươi & Bánh cốm
                </Link>
              </li>
              <li>
                <Link href="/#qua-bieu" className="hover:text-[#84CC16] transition-colors">
                  Set Quà Biếu Thu Hà Nội
                </Link>
              </li>
              <li>
                <a
                  href={zaloHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#84CC16] transition-colors inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#84CC16]" />
                  <span>Liên hệ tư vấn qua Zalo</span>
                </a>
              </li>
              <li>
                <Link href="/dang-nhap" className="hover:text-[#84CC16] transition-colors">
                  Đăng nhập Khách hàng / Admin
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact & Direct Zalo */}
          <div className="md:col-span-4 space-y-3.5">
            <h3 className="font-serif-heading text-lg font-semibold text-white">
              Liên hệ & Hỗ trợ Zalo
            </h3>
            <ul className="space-y-2.5 text-sm text-[#C4D6C1]">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#84CC16] shrink-0 mt-1" aria-hidden="true" />
                <span>{settings.address}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#84CC16] shrink-0" aria-hidden="true" />
                <a
                  href={zaloHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white underline-offset-2 hover:underline"
                >
                  Hotline / Zalo đặt cốm: <strong>{settings.zalo_phone}</strong>
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-[#84CC16] shrink-0" aria-hidden="true" />
                <span>Mở cửa: 06:00 – 21:30 mỗi ngày</span>
              </li>
            </ul>

            <div className="pt-1">
              <a
                href={zaloHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0068FF] hover:bg-[#0054CC] text-white text-xs font-bold shadow-md transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Nhắn Zalo Hỗ Trợ Ngay ({settings.zalo_phone})</span>
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#2A4230] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#93AD8F]">
          <p>© 2026 Nốm — Cốm Mễ Trì Gia Truyền 20 Năm.</p>
          <p>Thanh toán VietQR nhanh gọn • Hỗ trợ trực tiếp qua Zalo</p>
        </div>
      </div>
    </footer>
  );
}
