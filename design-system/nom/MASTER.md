# NỐM — Design System Master (`ui-ux-pro-max`)

> **Định vị thương hiệu:** **Nốm** — Cốm Mễ Trì gia truyền 20 năm phiên bản giao thoa **Truyền thống & Trẻ trung năng động** (Modern Heritage × Fresh Playful).
> Giữ trọn hồn cốt hai thập kỷ nghề làm cốm gia đình tại Làng Cốm Mễ Trì (lá sen, cốm non đầu vụ, nắng thu vàng lúa) nhưng trình bày bằng bố cục Bento hiện đại, bo góc mềm mại, typography sắc nét hỗ trợ tiếng Việt hoàn chỉnh và vi tương tác mượt mà.

---

## 1. Bảng màu (Color Tokens)

| Vai trò | Token CSS | Mã màu | Mô tả |
| :--- | :--- | :--- | :--- |
| **Primary** | `--color-primary` | `#2E6F40` | Xanh lá sen / cốm già (tương phản chuẩn WCAG AAA với chữ trắng) |
| **Primary Hover** | `--color-primary-hover` | `#235631` | Xanh rừng đậm khi hover/active |
| **Fresh Accent** | `--color-fresh` | `#65A30D` | Xanh cốm non tươi trẻ (dùng cho badge, điểm nhấn năng động) |
| **Fresh Soft** | `--color-fresh-soft` | `#ECFCCB` | Nền xanh cốm sữa dịu mắt cho tag & pill |
| **Autumn Gold (CTA phụ)** | `--color-amber` | `#D97706` | Vàng lúa chín / nắng thu Hà Nội (kích thích vị giác ẩm thực) |
| **Autumn Soft** | `--color-amber-soft` | `#FEF3C7` | Nền kem vàng nắng ấm |
| **Background** | `--color-bg` | `#FAF8F2` | Kem nếp ngà ấm áp (thay vì trắng lạnh công nghiệp) |
| **Surface / Card** | `--color-surface` | `#FFFFFF` | Thẻ sản phẩm nổi bật trên nền kem |
| **Surface Muted** | `--color-muted` | `#F1F5EE` | Nền phụ pha sắc cốm nhạt |
| **Foreground** | `--color-fg` | `#18281C` | Chữ chính màu than tre xanh thẫm |
| **Muted Text** | `--color-fg-muted` | `#526657` | Chữ mô tả phụ, dễ đọc |
| **Border** | `--color-border` | `#DCE6D7` | Viền mảnh hòa quyện tông xanh kem |
| **Destructive** | `--color-danger` | `#DC2626` | Cảnh báo / xóa / hủy đơn |

---

## 2. Kiểu chữ (Typography — Full Tiếng Việt)

- **Heading Font:** `Playfair Display` (Serif thanh lịch, gợi nét văn hóa quà thu Hà Nội và tiệm bánh thủ công cao cấp).
- **Body & UI Font:** `Be Vietnam Pro` (Thiết kế chuyên biệt cho dấu tiếng Việt, hiện đại, trẻ trung, rõ ràng ở mọi kích thước từ badge nhỏ đến bảng quản trị Admin).

---

## 3. Bố cục & Thành phần (Layout & Components)

- **Pattern chủ đạo:** Hero-Centric kể chuyện mùa cốm + Bento Highlight Grid + Bộ lọc danh mục tức thì + Giỏ hàng trượt (Slide-over Drawer) tiện lợi.
- **Bo góc (Border Radius):**
  - Thẻ lớn / Hero / Modal: `24px` (`rounded-3xl`)
  - Thẻ sản phẩm / Khung Admin: `20px` (`rounded-2xl`)
  - Nút bấm & Ô nhập liệu: `12px–9999px` (`rounded-xl` cho input, `rounded-full` cho CTA trẻ trung)
- **Quy tắc bắt buộc từ `ui-ux-pro-max`:**
  1. Không dùng emoji làm icon cấu trúc điều hướng — sử dụng bộ vector icon đồng nhất (`lucide-react`, nét `1.75px–2px`).
  2. Mọi phần tử tương tác đều có `cursor-pointer`, trạng thái `hover`, `active`, `focus-visible` và `disabled` rõ ràng.
  3. Phân tách rõ ràng trải nghiệm **Khách hàng** (ấm cúng, giàu cảm xúc ẩm thực) và **Admin Dashboard** (sáng sủa, mật độ thông tin hợp lý, thao tác CRUD nhanh gọn).
