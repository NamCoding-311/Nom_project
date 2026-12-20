import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { decryptOrderRow } from '@/lib/crypto-pii';
import { getClientIp, recordSecurityAudit } from '@/lib/security';
import { sendZaloSecurityAlert } from '@/lib/notify';
import type { Order, OrderItem, OrderStatus } from '@/lib/types';

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Bếp đang chuẩn bị',
  shipping: 'Đang giao cốm',
  completed: 'Đã giao thành công',
  cancelled: 'Đã hủy',
};

const VND_FORMAT = '#,##0 "đ"';

export async function GET(req: Request) {
  try {
    const admin = await requireAdmin();
    const { searchParams } = new URL(req.url);
    const fromDate = (searchParams.get('from') || '').trim(); // YYYY-MM-DD
    const toDate = (searchParams.get('to') || '').trim(); // YYYY-MM-DD
    const mode = searchParams.get('mode') === 'completed' ? 'completed' : 'valid'; // 'valid' | 'completed'

    const db = getDb();

    let whereSql = 'WHERE 1 = 1';
    const params: string[] = [];

    if (fromDate) {
      whereSql += ' AND date(o.created_at) >= date(?)';
      params.push(fromDate);
    }
    if (toDate) {
      whereSql += ' AND date(o.created_at) <= date(?)';
      params.push(toDate);
    }

    const orders = db
      .prepare(
        `SELECT o.*, u.email as user_email
         FROM orders o
         LEFT JOIN users u ON o.user_id = u.id
         ${whereSql}
         ORDER BY o.created_at DESC, o.id DESC`
      )
      .all(...params) as Order[];

    const getItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
    const hydratedOrders = orders.map((o) => ({
      ...decryptOrderRow(o),
      items: (getItems.all(o.id) as OrderItem[]).map((it) => ({ ...it })),
    }));

    const ip = getClientIp(req);
    const rangeDesc =
      fromDate || toDate ? `${fromDate || 'đầu kỳ'} → ${toDate || 'hôm nay'}` : 'Toàn thời gian';
    recordSecurityAudit({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'EXPORT_EXCEL_DATA',
      severity: 'warning',
      ip,
      details: `Xuất file Excel doanh thu & dữ liệu khách hàng (${hydratedOrders.length} đơn, phạm vi: ${rangeDesc})`,
    });

    // Fire non-blocking Zalo security alert so shop owner always knows when customer/order data is exported
    void sendZaloSecurityAlert(
      'Xuất file Excel Đơn hàng & Dữ liệu Khách hàng',
      `• Người xuất: ${admin.email} (IP: ${ip})\n• Số lượng đơn xuất: ${hydratedOrders.length} đơn\n• Phạm vi lọc: ${rangeDesc}`
    );

    const isCountedOrder = (status: OrderStatus) =>
      mode === 'completed' ? status === 'completed' : status !== 'cancelled';

    // Compute summary metrics
    let countedRevenue = 0;
    let completedRevenue = 0;
    let processingRevenue = 0;
    let codRevenue = 0;
    let bankingRevenue = 0;
    let validOrderCount = 0;
    let completedOrderCount = 0;
    let cancelledOrderCount = 0;

    // Daily aggregation map: YYYY-MM-DD -> stats
    const dailyMap = new Map<
      string,
      {
        date: string;
        totalOrders: number;
        completedOrders: number;
        processingOrders: number;
        cancelledOrders: number;
        revenue: number;
      }
    >();

    for (const o of hydratedOrders) {
      const day = (o.created_at || '').slice(0, 10) || 'Không rõ';
      if (!dailyMap.has(day)) {
        dailyMap.set(day, {
          date: day,
          totalOrders: 0,
          completedOrders: 0,
          processingOrders: 0,
          cancelledOrders: 0,
          revenue: 0,
        });
      }
      const d = dailyMap.get(day)!;
      d.totalOrders += 1;

      if (o.status === 'cancelled') {
        cancelledOrderCount += 1;
        d.cancelledOrders += 1;
      } else {
        validOrderCount += 1;
        if (o.status === 'completed') {
          completedOrderCount += 1;
          completedRevenue += o.total_amount;
          d.completedOrders += 1;
        } else {
          processingRevenue += o.total_amount;
          d.processingOrders += 1;
        }
      }

      if (isCountedOrder(o.status)) {
        countedRevenue += o.total_amount;
        d.revenue += o.total_amount;
        if (o.payment_method === 'banking') {
          bankingRevenue += o.total_amount;
        } else {
          codRevenue += o.total_amount;
        }
      }
    }

    const countedOrderDenom = mode === 'completed' ? completedOrderCount : validOrderCount;
    const avgOrderValue = countedOrderDenom > 0 ? Math.round(countedRevenue / countedOrderDenom) : 0;

    // Product performance query within the date filter & revenue mode
    const statusCondition =
      mode === 'completed' ? "o.status = 'completed'" : "o.status != 'cancelled'";

    let prodJoinDateSql = '';
    const prodParams: string[] = [];
    if (fromDate) {
      prodJoinDateSql += ' AND date(o.created_at) >= date(?)';
      prodParams.push(fromDate);
    }
    if (toDate) {
      prodJoinDateSql += ' AND date(o.created_at) <= date(?)';
      prodParams.push(toDate);
    }

    const productRows = db
      .prepare(
        `SELECT
            p.id,
            p.name,
            COALESCE(c.name, 'Chưa phân loại') as category_name,
            p.unit,
            p.price,
            p.stock,
            COALESCE(SUM(CASE WHEN o.id IS NOT NULL AND ${statusCondition} THEN oi.quantity ELSE 0 END), 0) as qty_sold,
            COALESCE(SUM(CASE WHEN o.id IS NOT NULL AND ${statusCondition} THEN oi.price * oi.quantity ELSE 0 END), 0) as item_revenue
         FROM products p
         LEFT JOIN categories c ON p.category_id = c.id
         LEFT JOIN order_items oi ON oi.product_id = p.id
         LEFT JOIN orders o ON o.id = oi.order_id ${prodJoinDateSql}
         GROUP BY p.id
         ORDER BY item_revenue DESC, qty_sold DESC, p.id ASC`
      )
      .all(...prodParams) as {
      id: number;
      name: string;
      category_name: string;
      unit: string;
      price: number;
      stock: number;
      qty_sold: number;
      item_revenue: number;
    }[];

    // Build Excel Workbook
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Nốm — Cốm Mễ Trì Gia Truyền 20 Năm';
    workbook.created = new Date();

    const rangeLabel =
      fromDate && toDate
        ? `Từ ngày ${fromDate} đến ngày ${toDate}`
        : fromDate
        ? `Từ ngày ${fromDate} đến nay`
        : toDate
        ? `Đến ngày ${toDate}`
        : 'Toàn bộ thời gian';

    const modeLabel =
      mode === 'completed'
        ? 'Chỉ tính đơn Đã giao thành công'
        : 'Tính tất cả đơn hợp lệ (không tính đơn Đã hủy)';

    const exportedAt = new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date());

    // =========================================================================
    // SHEET 1: TỔNG QUAN DOANH THU
    // =========================================================================
    const sheetSummary = workbook.addWorksheet('Tổng Quan Doanh Thu', {
      views: [{ showGridLines: true }],
    });

    sheetSummary.mergeCells('A1:F1');
    const titleCell = sheetSummary.getCell('A1');
    titleCell.value = 'BÁO CÁO DOANH THU — NỐM (CỐM MỄ TRÌ GIA TRUYỀN 20 NĂM)';
    titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E6F40' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
    sheetSummary.getRow(1).height = 32;

    sheetSummary.mergeCells('A2:F2');
    const subCell = sheetSummary.getCell('A2');
    subCell.value = `Kỳ báo cáo: ${rangeLabel}  |  Chế độ: ${modeLabel}  |  Xuất lúc: ${exportedAt} bởi ${admin.name}`;
    subCell.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF18281C' } };
    subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFCCB' } };
    subCell.alignment = { vertical: 'middle', horizontal: 'center' };
    sheetSummary.getRow(2).height = 22;

    // KPI Block
    sheetSummary.getCell('A4').value = 'CHỈ SỐ TỔNG HỢP';
    sheetSummary.getCell('A4').font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF2E6F40' } };

    const kpiRows: [string, number, boolean][] = [
      ['Tổng doanh thu thực tính (theo chế độ lọc)', countedRevenue, true],
      ['Doanh thu đơn Đã giao thành công', completedRevenue, true],
      ['Doanh thu đơn Đang xử lý / Đang giao', processingRevenue, true],
      ['Doanh thu thanh toán Tiền mặt (COD)', codRevenue, true],
      ['Doanh thu thanh toán Chuyển khoản QR', bankingRevenue, true],
      ['Giá trị trung bình mỗi đơn', avgOrderValue, true],
      ['Tổng số đơn hợp lệ', validOrderCount, false],
      ['Số đơn đã giao thành công', completedOrderCount, false],
      ['Số đơn đã hủy (loại trừ khỏi doanh thu)', cancelledOrderCount, false],
    ];

    let rowIdx = 5;
    for (const [label, val, isCurrency] of kpiRows) {
      sheetSummary.mergeCells(`A${rowIdx}:C${rowIdx}`);
      const cLabel = sheetSummary.getCell(`A${rowIdx}`);
      const cVal = sheetSummary.getCell(`D${rowIdx}`);
      cLabel.value = label;
      cVal.value = val;

      const isPrimary = rowIdx === 5;
      cLabel.font = { name: 'Arial', size: 10, bold: isPrimary };
      cVal.font = {
        name: 'Arial',
        size: isPrimary ? 11 : 10,
        bold: true,
        color: { argb: isPrimary ? 'FF2E6F40' : 'FF18281C' },
      };
      cVal.alignment = { horizontal: 'right' };
      if (isCurrency) cVal.numFmt = VND_FORMAT;

      for (const col of ['A', 'B', 'C', 'D']) {
        const cell = sheetSummary.getCell(`${col}${rowIdx}`);
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          bottom: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          left: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          right: { style: 'thin', color: { argb: 'FFDCE6D7' } },
        };
        if (isPrimary) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5EE' } };
        }
      }
      sheetSummary.getRow(rowIdx).height = 21;
      rowIdx++;
    }

    // Daily Breakdown Table
    rowIdx += 2;
    sheetSummary.getCell(`A${rowIdx}`).value = 'BẢNG DOANH THU THEO NGÀY';
    sheetSummary.getCell(`A${rowIdx}`).font = {
      name: 'Arial',
      size: 11,
      bold: true,
      color: { argb: 'FF2E6F40' },
    };
    rowIdx++;

    const dailyHeaders = [
      'Ngày',
      'Tổng đơn phát sinh',
      'Đơn hoàn thành',
      'Đơn đang xử lý',
      'Đơn đã hủy',
      'Doanh thu ghi nhận (VNĐ)',
    ];
    const dailyHeaderRow = sheetSummary.getRow(rowIdx);
    dailyHeaders.forEach((h, i) => {
      const cell = dailyHeaderRow.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF18281C' } };
      cell.alignment = { horizontal: i === 0 ? 'center' : 'right', vertical: 'middle' };
    });
    dailyHeaderRow.height = 24;
    rowIdx++;

    const sortedDays = Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date));
    for (const d of sortedDays) {
      const r = sheetSummary.getRow(rowIdx);
      r.getCell(1).value = d.date;
      r.getCell(1).alignment = { horizontal: 'center' };
      r.getCell(2).value = d.totalOrders;
      r.getCell(3).value = d.completedOrders;
      r.getCell(4).value = d.processingOrders;
      r.getCell(5).value = d.cancelledOrders;
      r.getCell(6).value = d.revenue;
      r.getCell(6).numFmt = VND_FORMAT;
      r.getCell(6).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF2E6F40' } };

      for (let c = 1; c <= 6; c++) {
        r.getCell(c).border = {
          top: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          bottom: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          left: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          right: { style: 'thin', color: { argb: 'FFDCE6D7' } },
        };
      }
      r.height = 20;
      rowIdx++;
    }

    // Daily Total Row
    const dailyTotalRow = sheetSummary.getRow(rowIdx);
    dailyTotalRow.getCell(1).value = 'TỔNG CỘNG';
    dailyTotalRow.getCell(1).alignment = { horizontal: 'center' };
    dailyTotalRow.getCell(2).value = hydratedOrders.length;
    dailyTotalRow.getCell(3).value = completedOrderCount;
    dailyTotalRow.getCell(4).value = validOrderCount - completedOrderCount;
    dailyTotalRow.getCell(5).value = cancelledOrderCount;
    dailyTotalRow.getCell(6).value = countedRevenue;
    dailyTotalRow.getCell(6).numFmt = VND_FORMAT;
    for (let c = 1; c <= 6; c++) {
      const cell = dailyTotalRow.getCell(c);
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF18281C' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFCCB' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF2E6F40' } },
        bottom: { style: 'medium', color: { argb: 'FF2E6F40' } },
      };
    }
    dailyTotalRow.height = 24;

    sheetSummary.columns = [
      { width: 20 },
      { width: 20 },
      { width: 18 },
      { width: 22 },
      { width: 16 },
      { width: 26 },
    ];

    // =========================================================================
    // SHEET 2: CHI TIẾT ĐƠN HÀNG
    // =========================================================================
    const sheetOrders = workbook.addWorksheet('Chi Tiết Đơn Hàng', {
      views: [{ state: 'frozen', ySplit: 3 }],
    });

    sheetOrders.mergeCells('A1:M1');
    const ordTitle = sheetOrders.getCell('A1');
    ordTitle.value = `SỔ CHI TIẾT ĐƠN ĐẶT CỐM (${rangeLabel})`;
    ordTitle.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    ordTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E6F40' } };
    ordTitle.alignment = { horizontal: 'center', vertical: 'middle' };
    sheetOrders.getRow(1).height = 28;

    sheetOrders.mergeCells('A2:M2');
    const ordSub = sheetOrders.getCell('A2');
    ordSub.value = `Tổng số dòng đơn: ${hydratedOrders.length} đơn  |  Chế độ ghi nhận doanh thu: ${modeLabel}`;
    ordSub.font = { name: 'Arial', size: 10, italic: true };
    ordSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5EE' } };
    ordSub.alignment = { horizontal: 'center', vertical: 'middle' };
    sheetOrders.getRow(2).height = 20;

    const orderHeaders = [
      'STT',
      'Mã đơn',
      'Thời gian đặt',
      'Khách hàng',
      'Số điện thoại',
      'Địa chỉ giao',
      'Chi tiết món cốm',
      'Tổng SL',
      'Thanh toán',
      'Trạng thái',
      'Giá trị đơn (VNĐ)',
      'Doanh thu ghi nhận (VNĐ)',
      'Ghi chú',
    ];

    const ordHeaderRow = sheetOrders.getRow(3);
    orderHeaders.forEach((h, idx) => {
      const cell = ordHeaderRow.getCell(idx + 1);
      cell.value = h;
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF18281C' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });
    ordHeaderRow.height = 25;

    let totalGross = 0;
    let totalQtyAll = 0;

    hydratedOrders.forEach((o, idx) => {
      const r = sheetOrders.getRow(4 + idx);
      const itemSummary = (o.items || [])
        .map((it) => `${it.product_name} (${it.unit}) x${it.quantity}`)
        .join('; ');
      const itemQty = (o.items || []).reduce((s, it) => s + it.quantity, 0);
      const recognized = isCountedOrder(o.status) ? o.total_amount : 0;

      totalGross += o.total_amount;
      totalQtyAll += itemQty;

      r.getCell(1).value = idx + 1;
      r.getCell(1).alignment = { horizontal: 'center' };
      r.getCell(2).value = o.order_code;
      r.getCell(2).font = { name: 'Arial', size: 10, bold: true };
      r.getCell(3).value = o.created_at;
      r.getCell(4).value = o.customer_name;
      r.getCell(5).value = o.customer_phone;
      r.getCell(6).value = o.customer_address;
      r.getCell(7).value = itemSummary;
      r.getCell(8).value = itemQty;
      r.getCell(8).alignment = { horizontal: 'center' };
      const payMethodLabel =
        o.payment_method === 'banking' ? 'Chuyển khoản QR' : 'Tiền mặt (COD)';
      const payStatusLabel =
        o.payment_status === 'paid'
          ? 'ĐÃ THANH TOÁN'
          : o.payment_status === 'verifying'
          ? 'Chờ check CK'
          : o.payment_method === 'cod'
          ? 'Thu hộ COD'
          : 'Chờ quét QR';
      r.getCell(9).value = `${payMethodLabel} (${payStatusLabel})`;
      if (o.payment_status === 'paid') {
        r.getCell(9).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF2E6F40' } };
      }
      r.getCell(10).value = STATUS_LABELS[o.status] || o.status;
      r.getCell(11).value = o.total_amount;
      r.getCell(11).numFmt = VND_FORMAT;
      r.getCell(12).value = recognized;
      r.getCell(12).numFmt = VND_FORMAT;
      r.getCell(12).font = {
        name: 'Arial',
        size: 10,
        bold: true,
        color: { argb: recognized > 0 ? 'FF2E6F40' : 'FF9CA3AF' },
      };
      r.getCell(13).value = o.note || '';

      if (o.status === 'cancelled') {
        r.getCell(10).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFDC2626' } };
      } else if (o.status === 'completed') {
        r.getCell(10).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF2E6F40' } };
      } else {
        r.getCell(10).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFD97706' } };
      }

      for (let c = 1; c <= 13; c++) {
        r.getCell(c).border = {
          top: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          bottom: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          left: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          right: { style: 'thin', color: { argb: 'FFDCE6D7' } },
        };
      }
      r.height = 22;
    });

    const ordTotalRowIdx = 4 + hydratedOrders.length;
    const ordTotalRow = sheetOrders.getRow(ordTotalRowIdx);
    ordTotalRow.getCell(1).value = '';
    ordTotalRow.getCell(2).value = 'TỔNG CỘNG';
    ordTotalRow.getCell(8).value = totalQtyAll;
    ordTotalRow.getCell(8).alignment = { horizontal: 'center' };
    ordTotalRow.getCell(11).value = totalGross;
    ordTotalRow.getCell(11).numFmt = VND_FORMAT;
    ordTotalRow.getCell(12).value = countedRevenue;
    ordTotalRow.getCell(12).numFmt = VND_FORMAT;

    for (let c = 1; c <= 13; c++) {
      const cell = ordTotalRow.getCell(c);
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF18281C' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFCCB' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF2E6F40' } },
        bottom: { style: 'medium', color: { argb: 'FF2E6F40' } },
      };
    }
    ordTotalRow.height = 25;

    sheetOrders.autoFilter = {
      from: { row: 3, column: 1 },
      to: { row: Math.max(3, ordTotalRowIdx - 1), column: 13 },
    };

    sheetOrders.columns = [
      { width: 7 },
      { width: 16 },
      { width: 20 },
      { width: 20 },
      { width: 15 },
      { width: 32 },
      { width: 45 },
      { width: 10 },
      { width: 28 },
      { width: 18 },
      { width: 18 },
      { width: 24 },
      { width: 26 },
    ];

    // =========================================================================
    // SHEET 3: DOANH THU THEO MÓN CỐM
    // =========================================================================
    const sheetProducts = workbook.addWorksheet('Doanh Thu Theo Món Cốm', {
      views: [{ state: 'frozen', ySplit: 2 }],
    });

    sheetProducts.mergeCells('A1:I1');
    const prodTitle = sheetProducts.getCell('A1');
    prodTitle.value = `THỐNG KÊ SẢN LƯỢNG & DOANH THU THEO MÓN CỐM (${rangeLabel})`;
    prodTitle.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    prodTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E6F40' } };
    prodTitle.alignment = { horizontal: 'center', vertical: 'middle' };
    sheetProducts.getRow(1).height = 28;

    const prodHeaders = [
      'STT',
      'Tên món cốm',
      'Danh mục',
      'Quy cách',
      'Giá bán hiện tại',
      'Số lượng đã bán',
      'Doanh thu mang lại (VNĐ)',
      'Tỷ trọng doanh thu',
      'Tồn kho hiện tại',
    ];
    const prodHeaderRow = sheetProducts.getRow(2);
    prodHeaders.forEach((h, idx) => {
      const cell = prodHeaderRow.getCell(idx + 1);
      cell.value = h;
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF18281C' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    prodHeaderRow.height = 24;

    const totalProductRevenue = productRows.reduce((s, p) => s + Number(p.item_revenue || 0), 0);
    const totalProductQty = productRows.reduce((s, p) => s + Number(p.qty_sold || 0), 0);

    productRows.forEach((p, idx) => {
      const r = sheetProducts.getRow(3 + idx);
      const rev = Number(p.item_revenue || 0);
      const share = totalProductRevenue > 0 ? rev / totalProductRevenue : 0;

      r.getCell(1).value = idx + 1;
      r.getCell(1).alignment = { horizontal: 'center' };
      r.getCell(2).value = p.name;
      r.getCell(2).font = { name: 'Arial', size: 10, bold: true };
      r.getCell(3).value = p.category_name;
      r.getCell(4).value = p.unit;
      r.getCell(5).value = p.price;
      r.getCell(5).numFmt = VND_FORMAT;
      r.getCell(6).value = Number(p.qty_sold || 0);
      r.getCell(6).alignment = { horizontal: 'center' };
      r.getCell(7).value = rev;
      r.getCell(7).numFmt = VND_FORMAT;
      r.getCell(7).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF2E6F40' } };
      r.getCell(8).value = share;
      r.getCell(8).numFmt = '0.0%';
      r.getCell(8).alignment = { horizontal: 'right' };
      r.getCell(9).value = p.stock;
      r.getCell(9).alignment = { horizontal: 'center' };

      for (let c = 1; c <= 9; c++) {
        r.getCell(c).border = {
          top: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          bottom: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          left: { style: 'thin', color: { argb: 'FFDCE6D7' } },
          right: { style: 'thin', color: { argb: 'FFDCE6D7' } },
        };
      }
      r.height = 21;
    });

    const prodTotalRow = sheetProducts.getRow(3 + productRows.length);
    prodTotalRow.getCell(2).value = 'TỔNG CỘNG';
    prodTotalRow.getCell(6).value = totalProductQty;
    prodTotalRow.getCell(6).alignment = { horizontal: 'center' };
    prodTotalRow.getCell(7).value = totalProductRevenue;
    prodTotalRow.getCell(7).numFmt = VND_FORMAT;
    prodTotalRow.getCell(8).value = totalProductRevenue > 0 ? 1 : 0;
    prodTotalRow.getCell(8).numFmt = '0.0%';

    for (let c = 1; c <= 9; c++) {
      const cell = prodTotalRow.getCell(c);
      cell.font = { name: 'Arial', size: 10, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFCCB' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF2E6F40' } },
        bottom: { style: 'medium', color: { argb: 'FF2E6F40' } },
      };
    }
    prodTotalRow.height = 24;

    sheetProducts.columns = [
      { width: 7 },
      { width: 34 },
      { width: 26 },
      { width: 22 },
      { width: 18 },
      { width: 18 },
      { width: 24 },
      { width: 18 },
      { width: 16 },
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    const todayStr = new Date().toISOString().slice(0, 10);
    const fileName = `Bao-cao-doanh-thu-Nom-Com-Me-Tri-${todayStr}.xlsx`;

    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json(
        { error: 'Chỉ Admin mới có quyền xuất báo cáo doanh thu Excel.' },
        { status: 403 }
      );
    }
    console.error('GET /api/admin/export-revenue error:', err);
    return NextResponse.json({ error: 'Không thể xuất file Excel doanh thu.' }, { status: 500 });
  }
}
