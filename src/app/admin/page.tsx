import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { AdminDashboardClient } from '@/components/AdminDashboardClient';
import { ShieldAlert } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/dang-nhap?role=admin');
  }

  if (user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-3xl bg-red-50 text-red-600 flex items-center justify-center">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="font-serif-heading text-3xl font-bold text-[#18281C]">
          Khu vực dành riêng cho Quản trị viên
        </h1>
        <p className="text-sm text-[#526657] leading-relaxed">
          Tài khoản hiện tại của bạn (<strong>{user.email}</strong>) là tài khoản{' '}
          <strong>Khách hàng</strong> nên không có quyền truy cập Bảng điều khiển Admin.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/"
            className="px-6 py-3 rounded-full bg-[#2E6F40] text-white text-sm font-semibold"
          >
            Về trang chủ mua cốm
          </Link>
          <Link
            href="/tai-khoan"
            className="px-6 py-3 rounded-full bg-white border border-[#DCE6D7] text-[#18281C] text-sm font-semibold"
          >
            Xem đơn hàng cá nhân
          </Link>
        </div>
      </div>
    );
  }

  return <AdminDashboardClient currentAdmin={user} />;
}
