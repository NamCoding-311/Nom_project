'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import {
  UserPlus,
  Mail,
  Lock,
  Phone,
  MapPin,
  User as UserIcon,
  Leaf,
  Check,
} from 'lucide-react';

export default function RegisterPage() {
  const { setUser, showToast } = useStore();
  const router = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanPhone = phone.trim().replace(/[\s.\-()]/g, '');
    if (!/^(\+?84|0)[0-9]{9,10}$/.test(cleanPhone)) {
      setError('Số điện thoại cần gồm 10–11 chữ số hợp lệ (ví dụ: 0988123456).');
      return;
    }

    if (password.length < 6) {
      setError('Mật khẩu cần có ít nhất 6 ký tự.');
      return;
    }

    if (password !== confirmPwd) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          phone,
          address,
          password,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Đăng ký không thành công.');
        return;
      }

      setUser(data.user);
      showToast(`Chào mừng ${data.user.name} gia nhập tiệm cốm Nốm!`);
      router.push('/');
      router.refresh();
    } catch {
      setError('Không thể kết nối máy chủ. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-white border border-[#DCE6D7] shadow-xl">
        {/* Left Benefits */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#2E6F40] to-[#18281C] text-white p-8 sm:p-10 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="w-11 h-11 rounded-2xl bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center">
              <Leaf className="w-6 h-6" />
            </div>

            <h1 className="font-serif-heading text-3xl sm:text-4xl font-bold leading-tight">
              Trở thành khách thân thiết của Nốm.
            </h1>

            <p className="text-sm text-[#D6E8D3] leading-relaxed">
              Tạo tài khoản Khách hàng chỉ trong 30 giây để trải nghiệm trọn vẹn dịch vụ đặt cốm
              tươi giao tận nhà.
            </p>

            <ul className="space-y-3 pt-2 text-sm text-[#ECFCCB]">
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#84CC16]/25 flex items-center justify-center">
                  <Check className="w-3.5 h-3.5 text-[#84CC16]" />
                </span>
                <span>Lưu sẵn địa chỉ & số điện thoại nhận cốm nhanh</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#84CC16]/25 flex items-center justify-center">
                  <Check className="w-3.5 h-3.5 text-[#84CC16]" />
                </span>
                <span>Theo dõi trạng thái đơn cốm theo thời gian thực</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#84CC16]/25 flex items-center justify-center">
                  <Check className="w-3.5 h-3.5 text-[#84CC16]" />
                </span>
                <span>Miễn phí viết thiệp tay khi gửi tặng Set Quà Thu</span>
              </li>
            </ul>
          </div>

          <p className="text-xs text-[#B9CCB2] pt-8">
            Mọi tài khoản đăng ký tại trang này được cấp vai trò <strong>Khách hàng</strong> an toàn
            và tách biệt hoàn toàn với hệ thống Quản trị viên.
          </p>
        </div>

        {/* Right Registration Form */}
        <div className="lg:col-span-7 p-7 sm:p-10 space-y-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#65A30D]">
              Đăng ký Khách hàng mới
            </span>
            <h2 className="font-serif-heading text-2xl sm:text-3xl font-bold text-[#18281C] mt-1">
              Tạo Tài Khoản Mua Cốm
            </h2>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                  Họ và tên *
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nguyễn Minh Anh"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:bg-white focus:border-[#2E6F40]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                  Số điện thoại (duy nhất) *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0988 123 456"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:bg-white focus:border-[#2E6F40]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                Địa chỉ Email *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="minhanh@gmail.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:bg-white focus:border-[#2E6F40]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                Địa chỉ nhận cốm mặc định (tùy chọn)
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#526657] absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Số nhà, đường, quận/huyện, Hà Nội..."
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:bg-white focus:border-[#2E6F40]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                  Mật khẩu (tối thiểu 6 ký tự) *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:bg-white focus:border-[#2E6F40]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                  Nhập lại mật khẩu *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:bg-white focus:border-[#2E6F40]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-6 rounded-full bg-[#2E6F40] hover:bg-[#235631] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>{loading ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}</span>
            </button>
          </form>

          <p className="text-center text-sm text-[#526657]">
            Đã có tài khoản?{' '}
            <Link href="/dang-nhap" className="font-bold text-[#2E6F40] hover:underline">
              Đăng nhập tại đây
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
