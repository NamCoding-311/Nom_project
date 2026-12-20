'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { Category, Product } from '@/lib/types';
import { useStore, formatVnd } from '@/context/StoreContext';
import { buildZaloUrl } from '@/components/PaymentQrCard';
import {
  Search,
  ShoppingBag,
  Sparkles,
  Leaf,
  Gift,
  Clock,
  MapPin,
  Eye,
  X,
  Plus,
  Minus,
  Check,
  ArrowUpRight,
  Flame,
  ShieldCheck,
  MessageCircle,
} from 'lucide-react';

export function StorefrontClient({
  initialProducts,
  categories,
}: {
  initialProducts: Product[];
  categories: Category[];
}) {
  const { addToCart, setCartOpen, user, settings } = useStore();
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [modalQty, setModalQty] = useState(1);

  const filteredProducts = useMemo(() => {
    let list = initialProducts.filter((p) => {
      if (selectedCat !== 'all' && p.category_slug !== selectedCat) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hit =
          p.name.toLowerCase().includes(q) ||
          p.short_desc.toLowerCase().includes(q) ||
          (p.badge && p.badge.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.price - a.price);
    } else {
      list = [...list].sort((a, b) => b.is_featured - a.is_featured || b.id - a.id);
    }
    return list;
  }, [initialProducts, selectedCat, query, sortBy]);

  const giftProducts = useMemo(
    () => initialProducts.filter((p) => p.category_slug === 'set-qua-bieu').slice(0, 2),
    [initialProducts]
  );

  const openModal = (product: Product) => {
    setActiveProduct(product);
    setModalQty(1);
  };

  return (
    <div className="space-y-20">
      {/* HERO SECTION: Hanoi Heritage × Youthful Bento Energy */}
      <section className="relative overflow-hidden pt-8 sm:pt-12 pb-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#ECFCCB] border border-[#CBE896] text-[#2E6F40] text-xs sm:text-sm font-semibold">
                <Sparkles className="w-4 h-4 text-[#65A30D]" aria-hidden="true" />
                <span>Cốm Mễ Trì Gia Truyền 20 Năm • Giã Tay Mới Mỗi Sáng</span>
              </div>

              <h1 className="font-serif-heading text-4xl sm:text-5xl lg:text-6xl font-bold text-[#18281C] leading-[1.14] tracking-tight">
                Gói trọn hương <span className="text-[#2E6F40] italic">cốm non Mễ Trì</span> trong
                diện mạo trẻ trung.
              </h1>

              <p className="text-base sm:text-lg text-[#526657] max-w-2xl leading-relaxed">
                Gần hai thập kỷ đỏ lửa bếp cốm gia đình tại làng cốm Mễ Trì: từ gói cốm mộc ủ lá sen
                Hồ Tây, bánh cốm ít ngọt 35%, chả cốm vàng giòn đến Mochi cốm kem phô mai bắt vị —{' '}
                <strong>Nốm</strong> mang thức quà chuẩn vị nhà làm đến bàn trà của bạn trong 2 giờ.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#thuc-don"
                  className="px-7 py-3.5 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white font-semibold text-sm sm:text-base shadow-md hover:shadow-lg transition-all inline-flex items-center gap-2"
                >
                  <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                  <span>Chọn món cốm ngay</span>
                </a>
                <a
                  href="#qua-bieu"
                  className="px-6 py-3.5 rounded-full bg-white hover:bg-[#FEF3C7]/60 text-[#18281C] border border-[#DCE6D7] font-semibold text-sm sm:text-base transition-all inline-flex items-center gap-2"
                >
                  <Gift className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
                  <span>Xem Set Quà Biếu</span>
                </a>
                <a
                  href={buildZaloUrl(settings.zalo_phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-3.5 rounded-full bg-[#0068FF]/10 hover:bg-[#0068FF] text-[#0068FF] hover:text-white border border-[#0068FF]/25 font-semibold text-sm sm:text-base transition-all inline-flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Tư vấn Zalo</span>
                </a>
              </div>

              {/* Quick Trust Pills */}
              <div className="grid grid-cols-3 gap-3 pt-4 max-w-xl">
                <div className="p-3.5 rounded-2xl bg-white border border-[#DCE6D7]">
                  <p className="font-serif-heading text-xl sm:text-2xl font-bold text-[#2E6F40]">
                    20 Năm
                  </p>
                  <p className="text-xs text-[#526657] mt-0.5">Nghề cốm gia truyền làng Mễ Trì</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-white border border-[#DCE6D7]">
                  <p className="font-serif-heading text-xl sm:text-2xl font-bold text-[#D97706]">
                    100%
                  </p>
                  <p className="text-xs text-[#526657] mt-0.5">Cốm mộc tự nhiên, không phẩm màu</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-white border border-[#DCE6D7]">
                  <p className="font-serif-heading text-xl sm:text-2xl font-bold text-[#65A30D]">
                    2 Giờ
                  </p>
                  <p className="text-xs text-[#526657] mt-0.5">Giao nhanh giữ nguyên độ dẻo</p>
                </div>
              </div>
            </div>

            {/* Right Bento Visual */}
            <div className="lg:col-span-5">
              <div className="relative rounded-3xl overflow-hidden bg-white border border-[#DCE6D7] shadow-xl p-3 space-y-3">
                <div className="relative rounded-2xl overflow-hidden aspect-[4/3]">
                  <img
                    src="/images/products/com-tuoi.jpg"
                    alt="Cốm non Mễ Trì gói lá sen"
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute top-3 left-3 px-3 py-1.5 rounded-full bg-[#18281C]/85 backdrop-blur-md text-[#ECFCCB] text-xs font-semibold inline-flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[#84CC16]" />
                    <span>Đặc sản Mễ Trì 20 năm</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="relative rounded-2xl overflow-hidden aspect-[4/3] group">
                    <img
                      src="/images/products/mochi-com.jpg"
                      alt="Mochi cốm non kem phô mai"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#ECFCCB]">
                        Sáng tạo Gen Z
                      </span>
                      <p className="text-xs font-semibold text-white">Mochi Cốm Kem Cheese</p>
                    </div>
                  </div>
                  <div className="relative rounded-2xl overflow-hidden aspect-[4/3] group">
                    <img
                      src="/images/products/cha-com.jpg"
                      alt="Chả cốm giò sống Ước Lễ"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#FEF3C7]">
                        Bếp mặn Hà thành
                      </span>
                      <p className="text-xs font-semibold text-white">Chả Cốm Ước Lễ Giòn</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ROLE BANNER QUICK CTA (Helpful for testing & onboarding) */}
      {!user && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-gradient-to-r from-[#18281C] via-[#23482C] to-[#2E6F40] text-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 shadow-md">
            <div className="space-y-1.5">
              <span className="inline-block px-3 py-1 rounded-full bg-[#84CC16]/20 text-[#ECFCCB] text-xs font-semibold">
                Thành viên Nốm & Quản trị viên
              </span>
              <h2 className="font-serif-heading text-2xl font-bold">
                Đăng nhập để đặt cốm tươi & theo dõi đơn hàng trực tuyến
              </h2>
              <p className="text-sm text-[#D1E3CE]">
                Hỗ trợ cổng đăng nhập riêng biệt cho <strong>Khách hàng</strong> mua sắm và{' '}
                <strong>Admin</strong> quản lý cửa hàng.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/dang-nhap"
                className="px-5 py-3 rounded-full bg-[#ECFCCB] hover:bg-white text-[#18281C] text-sm font-bold transition-colors"
              >
                Đăng nhập ngay
              </Link>
              <Link
                href="/dang-ky"
                className="px-5 py-3 rounded-full border border-white/30 hover:bg-white/10 text-white text-sm font-semibold transition-colors"
              >
                Tạo tài khoản Khách hàng
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* MAIN PRODUCT CATALOG */}
      <section id="thuc-don" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#65A30D]">
              Thực đơn tươi mới mỗi ngày
            </span>
            <h2 className="font-serif-heading text-3xl sm:text-4xl font-bold text-[#18281C] mt-1">
              Thức Quà Từ Hạt Cốm Non
            </h2>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[#526657] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm cốm tươi, bánh cốm, mochi..."
                className="w-full pl-9 pr-3.5 py-2.5 rounded-full bg-white border border-[#DCE6D7] text-sm focus:outline-none focus:border-[#2E6F40]"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sắp xếp sản phẩm"
              className="px-4 py-2.5 rounded-full bg-white border border-[#DCE6D7] text-sm font-medium text-[#18281C] focus:outline-none focus:border-[#2E6F40] cursor-pointer"
            >
              <option value="featured">Đề xuất nổi bật</option>
              <option value="price-asc">Giá: Thấp đến Cao</option>
              <option value="price-desc">Giá: Cao đến Thấp</option>
            </select>
          </div>
        </div>

        {/* Category Filter Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition-all cursor-pointer ${
              selectedCat === 'all'
                ? 'bg-[#2E6F40] text-white shadow-xs'
                : 'bg-white text-[#526657] border border-[#DCE6D7] hover:border-[#2E6F40] hover:text-[#18281C]'
            }`}
          >
            Tất cả món ({initialProducts.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.slug)}
              className={`px-4 py-2 rounded-full text-sm font-semibold transition-all cursor-pointer ${
                selectedCat === cat.slug
                  ? 'bg-[#2E6F40] text-white shadow-xs'
                  : 'bg-white text-[#526657] border border-[#DCE6D7] hover:border-[#2E6F40] hover:text-[#18281C]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#DCE6D7] p-12 text-center space-y-3">
            <p className="font-serif-heading text-xl font-semibold text-[#18281C]">
              Không tìm thấy món cốm phù hợp
            </p>
            <p className="text-sm text-[#526657]">
              Bạn thử đổi từ khóa hoặc chọn lại danh mục "Tất cả món" nhé.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCat('all');
                setQuery('');
              }}
              className="px-5 py-2.5 rounded-full bg-[#ECFCCB] text-[#2E6F40] text-sm font-semibold cursor-pointer"
            >
              Xem toàn bộ thực đơn
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => {
              const discountPct =
                product.original_price && product.original_price > product.price
                  ? Math.round(
                      ((product.original_price - product.price) / product.original_price) * 100
                    )
                  : 0;

              return (
                <article
                  key={product.id}
                  className="group rounded-3xl bg-white border border-[#DCE6D7] hover:border-[#65A30D] overflow-hidden shadow-2xs hover:shadow-xl transition-all duration-300 flex flex-col"
                >
                  {/* Image Container */}
                  <div
                    onClick={() => openModal(product)}
                    className="relative aspect-[4/3] overflow-hidden bg-[#F1F5EE] cursor-pointer"
                  >
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Badges */}
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                      {product.badge && (
                        <span className="px-3 py-1 rounded-full bg-[#18281C]/85 backdrop-blur-xs text-[#ECFCCB] text-xs font-semibold">
                          {product.badge}
                        </span>
                      )}
                      {discountPct > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-[#D97706] text-white text-xs font-bold">
                          -{discountPct}%
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openModal(product);
                      }}
                      aria-label={`Xem chi tiết ${product.name}`}
                      className="absolute bottom-3 right-3 p-2.5 rounded-full bg-white/90 hover:bg-white text-[#18281C] shadow-md opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Info */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#526657]">
                        <span className="font-medium text-[#2E6F40] bg-[#F1F5EE] px-2.5 py-0.5 rounded-full">
                          {product.category_name || 'Đặc sản cốm'}
                        </span>
                        <span>{product.unit}</span>
                      </div>

                      <h3
                        onClick={() => openModal(product)}
                        className="font-serif-heading text-xl font-bold text-[#18281C] group-hover:text-[#2E6F40] transition-colors cursor-pointer line-clamp-1"
                      >
                        {product.name}
                      </h3>

                      <p className="text-sm text-[#526657] line-clamp-2 leading-relaxed">
                        {product.short_desc}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#EDF2EA] flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-lg font-bold text-[#2E6F40]">
                            {formatVnd(product.price)}
                          </span>
                          {product.original_price && product.original_price > product.price && (
                            <span className="text-xs text-[#8A9B8E] line-through">
                              {formatVnd(product.original_price)}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#526657]">
                          {product.stock > 0 ? `Còn ${product.stock} phần` : 'Tạm hết mẻ hôm nay'}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={product.stock <= 0}
                        onClick={() => addToCart(product, 1)}
                        className="px-4 py-2.5 rounded-full bg-[#2E6F40] hover:bg-[#235631] disabled:bg-gray-300 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Thêm giỏ</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* GIFT COLLECTION SHOWCASE */}
      {giftProducts.length > 0 && (
        <section id="qua-bieu" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24">
          <div className="rounded-3xl bg-[#F1F5EE] border border-[#DCE6D7] p-6 sm:p-10 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-bold">
                  <Gift className="w-3.5 h-3.5" />
                  <span>Bộ Sưu Tập Quà Biếu Hà Thành</span>
                </span>
                <h2 className="font-serif-heading text-3xl sm:text-4xl font-bold text-[#18281C]">
                  Trao gửi hương thu tinh tế cho người trân quý
                </h2>
                <p className="text-sm sm:text-base text-[#526657]">
                  Mỗi hộp quà Nốm đều được đóng gói thủ công kèm lá sen tươi, trà sen Tây Hồ và
                  thiệp viết tay miễn phí theo lời nhắn khi bạn đặt đơn.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {giftProducts.map((gift) => (
                <div
                  key={gift.id}
                  className="rounded-2xl bg-white border border-[#DCE6D7] p-4 sm:p-5 flex flex-col sm:flex-row gap-5 items-center"
                >
                  <img
                    src={gift.image_url}
                    alt={gift.name}
                    className="w-full sm:w-44 h-44 rounded-xl object-cover shrink-0"
                  />
                  <div className="space-y-3 flex-1">
                    <span className="px-2.5 py-1 rounded-full bg-[#ECFCCB] text-[#2E6F40] text-xs font-bold">
                      {gift.badge || 'Quà biếu'}
                    </span>
                    <h3 className="font-serif-heading text-xl font-bold text-[#18281C]">
                      {gift.name}
                    </h3>
                    <p className="text-sm text-[#526657] line-clamp-2">{gift.short_desc}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-lg font-bold text-[#2E6F40]">
                        {formatVnd(gift.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          addToCart(gift, 1);
                          setCartOpen(true);
                        }}
                        className="px-4 py-2 rounded-full bg-[#18281C] hover:bg-[#2E6F40] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>Chọn làm quà</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* BENTO HERITAGE STORY */}
      <section id="cau-chuyen" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 rounded-3xl bg-[#18281C] text-white p-8 sm:p-10 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#84CC16]">
                <Leaf className="w-4 h-4" />
                <span>20 Năm Nghề Cốm Gia Truyền Mễ Trì</span>
              </span>
              <h2 className="font-serif-heading text-3xl sm:text-4xl font-bold leading-snug">
                Hai thập kỷ giữ lửa cối giã Mễ Trì, thổi làn gió mới cho hạt cốm nhà làm.
              </h2>
              <p className="text-sm sm:text-base text-[#C4D6C1] leading-relaxed">
                Suốt khoảng 20 năm gắn bó với nghề làm cốm truyền thống tại làng cốm Mễ Trì, gia đình
                chúng tôi tỉ mẩn chọn từng bông lúa nếp cái hoa vàng vừa khép sữa, rang chảo gang và
                giã tay đều đặn mỗi sớm tinh mơ. Tiếp nối nghề cha ông, bếp Nốm sáng tạo thêm bánh
                cốm ít ngọt, chả cốm, mochi cốm lạnh và sữa chua cốm rang giòn để thức quà Mễ Trì
                chinh phục cả thế hệ trẻ.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-2xl bg-white/10">
                <Clock className="w-5 h-5 text-[#84CC16] mb-2" />
                <p className="text-sm font-bold">Mẻ mới 6:00 sáng</p>
                <p className="text-xs text-[#C4D6C1] mt-0.5">Rang & giã trực tiếp tại Mễ Trì</p>
              </div>
              <div className="p-4 rounded-2xl bg-white/10">
                <ShieldCheck className="w-5 h-5 text-[#84CC16] mb-2" />
                <p className="text-sm font-bold">Không phẩm màu</p>
                <p className="text-xs text-[#C4D6C1] mt-0.5">Sắc xanh non tự nhiên 100%</p>
              </div>
              <div className="p-4 rounded-2xl bg-white/10">
                <MapPin className="w-5 h-5 text-[#84CC16] mb-2" />
                <p className="text-sm font-bold">Làng Cốm Mễ Trì</p>
                <p className="text-xs text-[#C4D6C1] mt-0.5">Uy tín gia đình suốt 20 năm</p>
              </div>
            </div>
          </div>

          <div className="rounded-3xl overflow-hidden border border-[#DCE6D7] bg-white flex flex-col">
            <img
              src="/images/products/xoi-com.jpg"
              alt="Xôi cốm hạt sen dừa tươi"
              className="w-full h-56 object-cover"
            />
            <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
              <div>
                <span className="text-xs font-bold text-[#D97706] uppercase tracking-wider">
                  Gợi ý thưởng thức
                </span>
                <h3 className="font-serif-heading text-2xl font-bold text-[#18281C] mt-1">
                  Cốm tươi nhâm nhi cùng chuối tiêu & trà sen ấm
                </h3>
                <p className="text-sm text-[#526657] mt-2 leading-relaxed">
                  Nhúm từng chút cốm non, nhai chậm để cảm nhận vị sữa lúa nếp quyện hương sen thanh
                  khiết.
                </p>
              </div>
              <a
                href="#thuc-don"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2E6F40] hover:underline"
              >
                <span>Khám phá cả 10 thức quà</span>
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* PRODUCT DETAIL QUICK-VIEW MODAL */}
      {activeProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setActiveProduct(null)}
            className="fixed inset-0 bg-[#18281C]/55 backdrop-blur-xs"
          />
          <div className="relative z-10 w-full max-w-2xl rounded-3xl bg-white border border-[#DCE6D7] shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
            <button
              type="button"
              onClick={() => setActiveProduct(null)}
              aria-label="Đóng chi tiết sản phẩm"
              className="absolute top-3.5 right-3.5 z-20 p-2 rounded-full bg-white/90 hover:bg-white text-[#18281C] shadow-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="aspect-square md:aspect-auto bg-[#F1F5EE]">
              <img
                src={activeProduct.image_url}
                alt={activeProduct.name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-[#ECFCCB] text-[#2E6F40] text-xs font-bold">
                    {activeProduct.category_name}
                  </span>
                  {activeProduct.badge && (
                    <span className="px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-bold">
                      {activeProduct.badge}
                    </span>
                  )}
                </div>

                <h3 className="font-serif-heading text-2xl font-bold text-[#18281C]">
                  {activeProduct.name}
                </h3>

                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-bold text-[#2E6F40]">
                    {formatVnd(activeProduct.price)}
                  </span>
                  <span className="text-xs text-[#526657]">/ {activeProduct.unit}</span>
                </div>

                <p className="text-sm text-[#526657] leading-relaxed">
                  {activeProduct.description}
                </p>

                <div className="rounded-2xl bg-[#FAF8F2] border border-[#DCE6D7] p-3.5 space-y-1.5 text-xs text-[#18281C]">
                  <div className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#2E6F40] shrink-0" />
                    <span>
                      <strong>Nguồn gốc:</strong> {activeProduct.origin}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#2E6F40] shrink-0" />
                    <span>
                      <strong>Bảo quản:</strong> {activeProduct.shelf_life}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#2E6F40] shrink-0" />
                    <span>
                      <strong>Tình trạng:</strong> Còn {activeProduct.stock} phần sẵn sàng giao
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <div className="inline-flex items-center rounded-full border border-[#DCE6D7] bg-[#FAF8F2]">
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                    className="p-2.5 text-[#18281C] hover:text-[#2E6F40] cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-3 text-sm font-bold">{modalQty}</span>
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => Math.min(activeProduct.stock, q + 1))}
                    className="p-2.5 text-[#18281C] hover:text-[#2E6F40] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={activeProduct.stock <= 0}
                  onClick={() => {
                    addToCart(activeProduct, modalQty);
                    setActiveProduct(null);
                  }}
                  className="flex-1 py-3 px-5 rounded-full bg-[#2E6F40] hover:bg-[#235631] text-white font-semibold text-sm cursor-pointer transition-colors"
                >
                  Thêm vào giỏ • {formatVnd(activeProduct.price * modalQty)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
