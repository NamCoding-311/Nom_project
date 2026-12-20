export type UserRole = 'admin' | 'customer';

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  role: UserRole;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  product_count?: number;
}

export interface Product {
  id: number;
  category_id: number | null;
  category_name?: string;
  category_slug?: string;
  name: string;
  slug: string;
  short_desc: string;
  description: string;
  price: number;
  original_price: number | null;
  unit: string;
  stock: number;
  image_url: string;
  badge: string;
  is_featured: number;
  is_active: number;
  shelf_life: string;
  origin: string;
  created_at: string;
}

export type OrderStatus = 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'verifying' | 'paid';

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  product_image: string;
  unit: string;
  price: number;
  quantity: number;
}

export interface Order {
  id: number;
  order_code: string;
  user_id: number | null;
  user_email?: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  note: string;
  payment_method: 'cod' | 'banking';
  payment_status: PaymentStatus;
  paid_at: string;
  transaction_ref: string;
  stock_deducted?: number;
  status: OrderStatus;
  total_amount: number;
  created_at: string;
  items?: OrderItem[];
}

export interface PaymentNotificationLog {
  id: number;
  order_id: number | null;
  order_code: string;
  amount: number;
  channel: string;
  status: string;
  message: string;
  created_at: string;
}

export interface SecurityAuditLog {
  id: number;
  actor_id: number | null;
  actor_email: string;
  action: string;
  severity: 'info' | 'warning' | 'critical';
  ip: string;
  details: string;
  created_at: string;
}

export type FontPairId =
  | 'fraunces-jakarta'
  | 'lora-jakarta'
  | 'baloo-quicksand'
  | 'jakarta-clean';

export interface PublicShopSettings {
  bank_id: string;
  bank_name: string;
  bank_account_no: string;
  bank_account_name: string;
  zalo_phone: string;
  hotline: string;
  address: string;
  assistant_name: string;
  font_pair?: FontPairId;
  sepay_pg_enabled?: boolean;
  sepay_env?: 'sandbox' | 'production';
}

export interface AdminShopSettings extends PublicShopSettings {
  gemini_api_key: string;
  has_gemini_key: boolean;
  payment_webhook_secret: string;
  zalo_webhook_url: string;
  zalo_oa_access_token: string;
  zalo_admin_user_id: string;
  sepay_merchant_id: string;
  sepay_secret_key: string;
}

