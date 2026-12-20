import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { decryptField } from '@/lib/crypto-pii';

export async function GET() {
  try {
    await requireAdmin();
    const db = getDb();

    const revenueRow = db
      .prepare(
        `SELECT COALESCE(SUM(total_amount), 0) as total_revenue,
                COUNT(*) as valid_orders
         FROM orders WHERE status != 'cancelled'`
      )
      .get() as { total_revenue: number; valid_orders: number };

    const paymentBreakdown = db
      .prepare(
        `SELECT
            COALESCE(SUM(CASE WHEN payment_method = 'banking' AND payment_status = 'paid' THEN total_amount ELSE 0 END), 0) as paid_qr_revenue,
            COALESCE(SUM(CASE WHEN payment_method = 'banking' AND payment_status != 'paid' THEN total_amount ELSE 0 END), 0) as unpaid_qr_revenue,
            COALESCE(SUM(CASE WHEN payment_method = 'cod' THEN total_amount ELSE 0 END), 0) as cod_revenue,
            COUNT(CASE WHEN payment_method = 'banking' THEN 1 END) as banking_count,
            COUNT(CASE WHEN payment_method = 'cod' THEN 1 END) as cod_count,
            COUNT(CASE WHEN payment_status = 'paid' THEN 1 END) as paid_count,
            COUNT(CASE WHEN payment_status = 'verifying' THEN 1 END) as verifying_count
         FROM orders
         WHERE status != 'cancelled'`
      )
      .get() as {
      paid_qr_revenue: number;
      unpaid_qr_revenue: number;
      cod_revenue: number;
      banking_count: number;
      cod_count: number;
      paid_count: number;
      verifying_count: number;
    };

    const pendingRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM orders WHERE status = 'pending'`)
      .get() as { cnt: number };

    const completedRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM orders WHERE status = 'completed'`)
      .get() as { cnt: number };

    const customersRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'customer'`)
      .get() as { cnt: number };

    const productsRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM products`)
      .get() as { cnt: number };

    const lowStockProducts = db
      .prepare(
        `SELECT id, name, stock, unit, image_url
         FROM products
         WHERE stock <= 15
         ORDER BY stock ASC LIMIT 5`
      )
      .all();

    const rawNotifications = db
      .prepare('SELECT * FROM payment_notifications ORDER BY id DESC LIMIT 6')
      .all() as { id: number; message: string; [k: string]: unknown }[];
    const recentNotifications = rawNotifications.map((n) => ({
      ...n,
      message: decryptField(n.message),
    }));

    const recentSecurityLogs = db
      .prepare('SELECT * FROM security_audit_logs ORDER BY id DESC LIMIT 12')
      .all()
      .map((r: Record<string, unknown>) => ({ ...r }));

    return NextResponse.json({
      stats: {
        totalRevenue: revenueRow.total_revenue,
        totalOrders: revenueRow.valid_orders,
        pendingOrders: pendingRow.cnt,
        completedOrders: completedRow.cnt,
        totalCustomers: customersRow.cnt,
        totalProducts: productsRow.cnt,
        paidQrRevenue: paymentBreakdown.paid_qr_revenue,
        unpaidQrRevenue: paymentBreakdown.unpaid_qr_revenue,
        codRevenue: paymentBreakdown.cod_revenue,
        bankingCount: paymentBreakdown.banking_count,
        codCount: paymentBreakdown.cod_count,
        paidCount: paymentBreakdown.paid_count,
        verifyingCount: paymentBreakdown.verifying_count,
        lowStockProducts,
        recentNotifications,
        recentSecurityLogs,
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_ADMIN') {
      return NextResponse.json({ error: 'Truy cập bị từ chối.' }, { status: 403 });
    }
    console.error('GET /api/admin/stats error:', err);
    return NextResponse.json({ error: 'Không thể tải thống kê.' }, { status: 500 });
  }
}
