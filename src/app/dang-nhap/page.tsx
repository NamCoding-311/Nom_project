'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import type { UserRole } from '@/lib/types';
import {
  User as UserIcon,
  ShieldCheck,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  KeyRound,
  RefreshCw,
  ArrowLeft,
} from 'lucide-react';

export default function LoginPage() {
  const { setUser, showToast } = useStore();
  const router = useRouter();

  const [roleTab, setRoleTab] = useState<UserRole>('customer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Admin 2FA OTP State
  const [otpStep, setOtpStep] = useState(false);
  const [challengeId, setChallengeId] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [sentViaZalo, setSentViaZalo] = useState(false);
  const [maskedTarget, setMaskedTarget] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>(undefined);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);

  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('role') === 'admin') {
      setRoleTab('admin');
    }
  }, []);

  useEffect(() => {
    if (!otpStep) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
      setResendCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpStep]);

  const fillCustomerDemo = () => {
    setRoleTab('customer');
    setOtpStep(false);
    setError('');
    setEmail('khachhang@nomhanoi.vn');
    setPassword('Khach@123');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          expectedRole: roleTab,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Đăng nhập không thành công.');
        return;
      }

      // Admin 2FA OTP Step Triggered
      if (data.requires_otp && data.challenge_id) {
        setChallengeId(data.challenge_id);
        setOtpDigits(['', '', '', '', '', '']);
        setSecondsLeft(Number(data.expires_in || 300));
        setResendCooldown(30);
        setSentViaZalo(Boolean(data.sent_via_zalo));
        setMaskedTarget(data.masked_target || '');
        setDevOtpHint(data.dev_otp_hint);
        setOtpStep(true);
        showToast(
          data.sent_via_zalo
            ? `Đã gửi mã OTP 6 số về Zalo ${data.masked_target}!`
            : 'Đã tạo mã OTP xác thực 2 lớp Admin!'
        );
        setTimeout(() => otpRefs.current[0]?.focus(), 80);
        return;
      }

      setUser(data.user);
      showToast(`Chào mừng ${data.user.name} quay lại tiệm cốm Nốm!`);
      router.push('/');
      router.refresh();
    } catch {
      setError('Không thể kết nối máy chủ. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const handleDigitChange = (idx: number, val: string) => {
    const clean = val.replace(/[^0-9]/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[idx] = '';
      setOtpDigits(next);
      return;
    }

    // Handle multi-digit paste or typing
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, chars.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số mã OTP.');
      return;
    }

    setError('');
    setVerifyingOtp(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challenge_id: challengeId,
          otp_code: code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Mã OTP không hợp lệ.');
        return;
      }

      setUser(data.user);
      showToast(`Xác thực 2 lớp thành công! Xin chào Quản trị viên ${data.user.name}.`);
      router.push('/admin');
      router.refresh();
    } catch {
      setError('Lỗi kết nối khi xác thực OTP.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resendingOtp) return;
    setError('');
    setResendingOtp(true);
    try {
      const res = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challenge_id: challengeId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Không thể gửi lại mã OTP.');
        return;
      }

      setOtpDigits(['', '', '', '', '', '']);
      setSecondsLeft(Number(data.expires_in || 300));
      setResendCooldown(30);
      setSentViaZalo(Boolean(data.sent_via_zalo));
      setDevOtpHint(data.dev_otp_hint);
      showToast('Đã gửi lại mã OTP 6 số mới!');
      otpRefs.current[0]?.focus();
    } catch {
      setError('Lỗi kết nối khi gửi lại mã OTP.');
    } finally {
      setResendingOtp(false);
    }
  };

  const formatCountdown = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-white border border-[#DCE6D7] shadow-xl">
        {/* Left Visual Story Panel */}
        <div className="lg:col-span-5 bg-[#18281C] text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="space-y-4 relative z-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#84CC16]/20 text-[#ECFCCB] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[#84CC16]" />
              <span>Bảo mật Tài khoản Nốm 2FA</span>
            </span>

            <h1 className="font-serif-heading text-3xl sm:text-4xl font-bold leading-tight">
              {otpStep
                ? 'Xác thực 2 lớp (2FA) bảo vệ Cửa hàng.'
                : roleTab === 'customer'
                ? 'Thưởng thức hương cốm tươi mỗi ngày.'
                : 'Cổng điều hành cửa hàng Nốm.'}
            </h1>

            <p className="text-sm text-[#C4D6C1] leading-relaxed">
              {otpStep
                ? 'Để ngăn chặn chiếm quyền đổi Số tài khoản QR và bảo vệ dữ liệu khách hàng, mọi phiên đăng nhập Admin đều bắt buộc xác minh qua mã OTP 6 số.'
                : roleTab === 'customer'
                ? 'Đăng nhập tài khoản Khách hàng để đặt món cốm nhanh chóng, lưu địa chỉ giao hàng và theo dõi tiến trình từng đơn cốm.'
                : 'Dành riêng cho Quản trị viên (Admin): được bảo vệ bằng khóa chống dò mật khẩu (Rate-Limit) và xác thực đa yếu tố (OTP 2FA).'}
            </p>
          </div>

          {/* Safe Demo Helper (Only Customer sample — Admin credentials are NO LONGER exposed!) */}
          <div className="mt-8 p-4 rounded-2xl bg-white/10 border border-white/15 space-y-2.5 relative z-10">
            {roleTab === 'customer' ? (
              <>
                <p className="text-xs font-semibold text-[#ECFCCB]">
                  Trải nghiệm mua sắm nhanh cho Khách hàng:
                </p>
                <button
                  type="button"
                  onClick={fillCustomerDemo}
                  className="w-full text-left px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors text-xs cursor-pointer"
                >
                  <span className="font-bold text-[#84CC16] block">
                    Điền tài khoản Khách hàng mẫu
                  </span>
                  <span className="text-[#D5E5D2]">khachhang@nomhanoi.vn</span>
                </button>
              </>
            ) : (
              <div className="space-y-1 text-xs text-[#D5E5D2]">
                <p className="font-bold text-[#FBBF24] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Chế độ Bảo mật Quản trị 2 lớp (2FA)</span>
                </p>
                <p className="leading-relaxed">
                  Tài khoản Admin không hiển thị mật khẩu mẫu công khai. Sau khi nhập đúng mật khẩu,
                  hệ thống sẽ gửi mã OTP 6 số về Zalo chủ shop để xác minh.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="lg:col-span-7 p-7 sm:p-10 space-y-6">
          {otpStep ? (
            /* STEP 2: ADMIN 6-DIGIT OTP VERIFICATION */
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => {
                  setOtpStep(false);
                  setError('');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#526657] hover:text-[#18281C] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Quay lại màn hình đăng nhập</span>
              </button>

              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#ECFCCB] text-[#2E6F40] flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <h2 className="font-serif-heading text-2xl sm:text-3xl font-bold text-[#18281C]">
                  Nhập Mã OTP Quản Trị (6 số)
                </h2>
                <p className="text-sm text-[#526657] leading-relaxed">
                  {sentViaZalo ? (
                    <>
                      Mã xác thực 6 số vừa được gửi trực tiếp về Zalo chủ shop{' '}
                      <strong className="text-[#18281C]">{maskedTarget}</strong>.
                    </>
                  ) : (
                    <>
                      Mã xác thực 6 số đã được tạo cho phiên đăng nhập Admin (hiệu lực còn{' '}
                      <strong className="text-[#2E6F40]">{formatCountdown(secondsLeft)}</strong>).
                    </>
                  )}
                </p>
              </div>

              {devOtpHint && (
                <div className="p-3.5 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-xs text-[#92400E] space-y-1.5">
                  <p className="font-bold">
                    Chế độ Localhost (Chưa nối Zalo Bot ở Mục 4 Admin):
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span>
                      Mã OTP trong Terminal của bạn là:{' '}
                      <strong className="text-base tracking-widest text-[#18281C] bg-white px-2.5 py-0.5 rounded-lg border border-[#FDE68A]">
                        {devOtpHint}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOtpDigits(devOtpHint.split(''))}
                      className="px-3 py-1 rounded-full bg-[#92400E] text-white font-bold cursor-pointer"
                    >
                      Điền nhanh OTP
                    </button>
                  </div>
                  <p className="text-[11px] opacity-85">
                    * Khi bạn kết nối Zalo Bot ở Mục 4 Admin (hoặc chạy Production), khung này tự
                    động ẩn hoàn toàn và mã chỉ gửi riêng về điện thoại Zalo của bạn.
                  </p>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="space-y-6">
                <div className="flex items-center justify-between sm:justify-start sm:gap-3">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                      aria-label={`Số OTP thứ ${idx + 1}`}
                      className="w-11 h-13 sm:w-13 sm:h-14 rounded-2xl bg-[#FAF8F2] border-2 border-[#DCE6D7] focus:border-[#2E6F40] focus:bg-white text-center text-xl font-bold text-[#18281C] focus:outline-none transition-colors"
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs text-[#526657]">
                  <span>
                    Thời gian hiệu lực:{' '}
                    <strong className={secondsLeft < 60 ? 'text-red-600' : 'text-[#2E6F40]'}>
                      {formatCountdown(secondsLeft)}
                    </strong>
                  </span>

                  <button
                    type="button"
                    disabled={resendCooldown > 0 || resendingOtp}
                    onClick={handleResendOtp}
                    className="inline-flex items-center gap-1.5 font-bold text-[#2E6F40] disabled:text-gray-400 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                    <span>
                      {resendCooldown > 0
                        ? `Gửi lại mã sau (${resendCooldown}s)`
                        : 'Gửi lại mã OTP mới'}
                    </span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={verifyingOtp || otpDigits.join('').length !== 6}
                  className="w-full py-3.5 px-6 rounded-full bg-[#18281C] hover:bg-[#2E6F40] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#84CC16]" />
                  <span>
                    {verifyingOtp ? 'Đang kiểm tra mã OTP...' : 'Xác nhận OTP & Vào trang Admin'}
                  </span>
                </button>
              </form>
            </div>
          ) : (
            /* STEP 1: EMAIL & PASSWORD */
            <>
              {/* Role Switcher Tabs */}
              <div
                role="tablist"
                aria-label="Chọn vai trò đăng nhập"
                className="grid grid-cols-2 p-1.5 rounded-2xl bg-[#F1F5EE] border border-[#DCE6D7]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleTab === 'customer'}
                  onClick={() => {
                    setRoleTab('customer');
                    setError('');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    roleTab === 'customer'
                      ? 'bg-white text-[#2E6F40] shadow-xs'
                      : 'text-[#526657] hover:text-[#18281C]'
                  }`}
                >
                  <UserIcon className="w-4 h-4" />
                  <span>Khách hàng</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={roleTab === 'admin'}
                  onClick={() => {
                    setRoleTab('admin');
                    setError('');
                  }}
                  className={`py-2.5 px-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    roleTab === 'admin'
                      ? 'bg-[#18281C] text-[#ECFCCB] shadow-xs'
                      : 'text-[#526657] hover:text-[#18281C]'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Quản trị viên (2FA)</span>
                </button>
              </div>

              <div>
                <h2 className="font-serif-heading text-2xl font-bold text-[#18281C]">
                  {roleTab === 'customer'
                    ? 'Đăng nhập Khách hàng'
                    : 'Đăng nhập Quản trị viên (Bước 1/2)'}
                </h2>
                <p className="text-sm text-[#526657] mt-1">
                  {roleTab === 'customer'
                    ? 'Nhập email và mật khẩu thành viên của bạn.'
                    : 'Nhập thông tin tài khoản Admin — hệ thống sẽ gửi tiếp mã OTP 6 số để xác minh.'}
                </p>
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
                <div>
                  <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                    Địa chỉ Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={
                        roleTab === 'admin' ? 'admin@nomhanoi.vn' : 'khachhang@nomhanoi.vn'
                      }
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:bg-white focus:border-[#2E6F40]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18281C] mb-1.5">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPwd ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#FAF8F2] border border-[#DCE6D7] text-sm focus:outline-none focus:bg-white focus:border-[#2E6F40]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#526657] hover:text-[#18281C] p-1 cursor-pointer"
                    >
                      {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={`w-full py-3.5 px-6 rounded-full font-semibold text-sm text-white flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60 ${
                    roleTab === 'admin'
                      ? 'bg-[#18281C] hover:bg-[#2A4230]'
                      : 'bg-[#2E6F40] hover:bg-[#235631]'
                  }`}
                >
                  <span>
                    {loading
                      ? 'Đang xác thực...'
                      : roleTab === 'admin'
                      ? 'Nhận mã OTP & Tiếp tục'
                      : 'Đăng nhập mua cốm'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {roleTab === 'customer' ? (
                <p className="text-center text-sm text-[#526657] pt-2">
                  Chưa có tài khoản Khách hàng?{' '}
                  <Link href="/dang-ky" className="font-bold text-[#2E6F40] hover:underline">
                    Đăng ký miễn phí ngay
                  </Link>
                </p>
              ) : (
                <p className="text-center text-xs text-[#526657] pt-2">
                  Bảo vệ chống Brute-force: Nhập sai quá 5 lần sẽ tự động khóa tạm thời 15 phút.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
