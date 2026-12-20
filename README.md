# Nốm — Cốm Mễ Trì Gia Truyền 20 Năm

Website thương mại điện tử Full-stack cho thương hiệu **Nốm — Cốm Mễ Trì Gia Truyền 20 Năm** (Cốm non Mễ Trì gói lá sen, Bánh cốm ít ngọt nhà làm, Chả cốm Ước Lễ, Xôi cốm hạt sen, Mochi cốm kem phô mai & Set quà biếu Thu Hà Nội).

---

## Công nghệ & Kiến trúc Bảo mật

- **Framework:** Next.js 15 (App Router, React 19, TypeScript) + Tailwind CSS v4
- **Typography:** Bộ 4 cặp font tiếng Việt chuyển đổi trực tiếp (`Fraunces` + `Plus Jakarta Sans`, `Lora`, `Baloo 2`, `Quicksand`)
- **Cơ sở dữ liệu:** Node.js Built-in SQLite (`node:sqlite` — WAL mode, tự khởi tạo `data/nom.sqlite`)
- **Bảo mật 5 lớp (Security & Data Breach Shield):**
  - **Authentication & Rate-Limiting:** Mật khẩu băm `scrypt` + `timingSafeEqual`, phiên đăng nhập `jti` thu hồi tức thì trên server, tự động khóa 15 phút khi nhập sai quá 5 lần.
  - **Admin MFA / 2FA (OTP 6 số qua Zalo):** Đăng nhập Quản trị viên bắt buộc xác thực bước 2 bằng mã OTP 6 số gửi thẳng về Zalo chủ shop.
  - **Mã hóa `AES-256-GCM` chống lộ dữ liệu:** Toàn bộ SĐT, địa chỉ giao hàng, ghi chú đơn và khóa API trong SQLite được mã hóa `AES-256-GCM` với khóa chủ `NOM_DATA_ENCRYPTION_KEY` tách rời tại `.env.local` + chỉ mục mù `HMAC-SHA256` chống trùng SĐT.
  - **HTTP Security Headers & CSRF Shield:** Bật `CSP`, `X-Frame-Options: DENY`, `nosniff`, chống lưu cache dữ liệu nhạy cảm (`Cache-Control: no-store, private`) và chặn CSRF chéo trang.
  - **Kiểm toán An ninh & Cảnh báo Zalo:** Tự động ghi `security_audit_logs` và bắn cảnh báo Zalo khi xuất file Excel đơn hàng, đổi STK nhận QR hoặc nâng quyền Admin.
- **Thanh toán & Trợ lý AI:** Mã VietQR động, đối soát tự động qua SePay/Casso Webhook & `sepay-pg-node`, thông báo đơn đã thanh toán về Zalo Bot, xuất báo cáo doanh thu `.xlsx` nhiều sheet (`exceljs`), và Trợ lý AI tư vấn chuyên biệt về cốm Mễ Trì.

---

## Cài đặt & Khởi chạy trên máy mới

1. Cài đặt thư viện:
   ```bash
   npm install
   ```
2. Sao chép file cấu hình môi trường:
   ```bash
   cp .env.example .env.local
   ```
   *(Nếu để trống `NOM_DATA_ENCRYPTION_KEY`, hệ thống sẽ tự sinh khóa ngẫu nhiên 256-bit vào `.env.local` ở lần chạy đầu tiên).*
3. Khởi động server phát triển:
   ```bash
   npm run dev
   ```
4. Truy cập cửa hàng tại **http://localhost:3000** (khi khởi tạo DB mới lần đầu, mật khẩu Admin khởi tạo ngẫu nhiên sẽ được in một lần duy nhất trên cửa sổ Terminal của server).
