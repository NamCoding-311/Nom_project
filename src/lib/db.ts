import { mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { randomBytes, scryptSync } from 'node:crypto';
import {
  decryptField,
  encryptField,
  hashPhoneBlindIndex,
  isEncryptedField,
} from './crypto-pii';

const requireNode = createRequire(import.meta.url);
const { DatabaseSync } = requireNode('node:sqlite');

type SQLiteDb = InstanceType<typeof DatabaseSync>;

declare global {
  // eslint-disable-next-line no-var
  var __nomDb: SQLiteDb | undefined;
  // eslint-disable-next-line no-var
  var __nomPiiMigrated: boolean | undefined;
}

export const ENCRYPTED_SETTING_KEYS = [
  'gemini_api_key',
  'payment_webhook_secret',
  'zalo_webhook_url',
  'zalo_oa_access_token',
  'sepay_secret_key',
] as const;

function makeHash(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function slugifyVi(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeViPhone(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/[\s.\-()]/g, '');
  const intlMatch = cleaned.match(/^(\+?84)([0-9]{9,10})$/);
  if (intlMatch) {
    return `0${intlMatch[2]}`;
  }
  return cleaned;
}

export function isValidViPhone(normalized: string): boolean {
  return /^0[0-9]{9,10}$/.test(normalized);
}

export function getDb(): SQLiteDb {
  if (global.__nomDb) {
    ensurePaymentSchema(global.__nomDb);
    return global.__nomDb;
  }

  const dataDir = join(process.cwd(), 'data');
  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = join(dataDir, 'nom.sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  initSchemaAndSeed(db);
  ensurePaymentSchema(db);
  global.__nomDb = db;
  return db;
}

export function ensurePaymentSchema(db: SQLiteDb): void {
  const cols = db.prepare("PRAGMA table_info('orders')").all() as { name: string }[];
  const colNames = new Set(cols.map((c) => c.name));

  if (!colNames.has('payment_status')) {
    db.exec("ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'unpaid'");
    db.exec("UPDATE orders SET payment_status = 'paid' WHERE status = 'completed'");
  }
  if (!colNames.has('paid_at')) {
    db.exec("ALTER TABLE orders ADD COLUMN paid_at TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('transaction_ref')) {
    db.exec("ALTER TABLE orders ADD COLUMN transaction_ref TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('stock_deducted')) {
    db.exec('ALTER TABLE orders ADD COLUMN stock_deducted INTEGER NOT NULL DEFAULT 1');
    db.exec("UPDATE orders SET stock_deducted = 0 WHERE status = 'cancelled'");
  }

  // Add phone_hash blind index column to users for encrypted unique phone check
  const userCols = db.prepare("PRAGMA table_info('users')").all() as { name: string }[];
  const userColNames = new Set(userCols.map((c) => c.name));
  if (!userColNames.has('phone_hash')) {
    db.exec("ALTER TABLE users ADD COLUMN phone_hash TEXT NOT NULL DEFAULT ''");
  }

  db.exec(`
    DROP INDEX IF EXISTS idx_users_phone_unique;

    CREATE TABLE IF NOT EXISTS payment_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      order_code TEXT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      channel TEXT NOT NULL DEFAULT 'zalo',
      status TEXT NOT NULL DEFAULT 'sent',
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS auth_rate_limits (
      key TEXT PRIMARY KEY,
      fail_count INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      jti TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      ip TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS admin_otp_challenges (
      challenge_id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      otp_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      last_sent_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS security_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_email TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      ip TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  if (!global.__nomPiiMigrated) {
    migrateExistingPlaintextPii(db);
    global.__nomPiiMigrated = true;
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_hash_unique
      ON users(phone_hash) WHERE phone_hash != '';
  `);
}

function migrateExistingPlaintextPii(db: SQLiteDb): void {
  db.exec('BEGIN');
  try {
    // 1. Migrate users (phone, phone_hash, address) + deduplicate phone_hash if any legacy dup
    const users = db
      .prepare('SELECT id, phone, phone_hash, address FROM users ORDER BY id ASC')
      .all() as { id: number; phone: string; phone_hash: string; address: string }[];

    const seenPhoneHashes = new Set<string>();
    const updateUser = db.prepare(
      'UPDATE users SET phone = ?, phone_hash = ?, address = ? WHERE id = ?'
    );

    for (const u of users) {
      const plainPhone = normalizeViPhone(decryptField(u.phone));
      let pHash = plainPhone ? hashPhoneBlindIndex(plainPhone) : '';
      let encPhone = plainPhone ? encryptField(plainPhone) : '';

      if (pHash && seenPhoneHashes.has(pHash)) {
        // Deduplicate legacy colliding phone keeping earliest user
        pHash = '';
        encPhone = '';
      } else if (pHash) {
        seenPhoneHashes.add(pHash);
      }

      const encAddr = u.address ? encryptField(decryptField(u.address)) : '';
      const needsUpdate =
        !isEncryptedField(u.phone) && Boolean(plainPhone) ||
        u.phone_hash !== pHash ||
        (Boolean(u.address) && !isEncryptedField(u.address));

      if (needsUpdate) {
        updateUser.run(encPhone, pHash, encAddr, u.id);
      }
    }

    // 2. Migrate orders (customer_phone, customer_address, note)
    const orders = db
      .prepare('SELECT id, customer_phone, customer_address, note FROM orders')
      .all() as {
      id: number;
      customer_phone: string;
      customer_address: string;
      note: string;
    }[];
    const updateOrder = db.prepare(
      'UPDATE orders SET customer_phone = ?, customer_address = ?, note = ? WHERE id = ?'
    );
    for (const o of orders) {
      if (
        (o.customer_phone && !isEncryptedField(o.customer_phone)) ||
        (o.customer_address && !isEncryptedField(o.customer_address)) ||
        (o.note && !isEncryptedField(o.note))
      ) {
        updateOrder.run(
          encryptField(o.customer_phone),
          encryptField(o.customer_address),
          encryptField(o.note),
          o.id
        );
      }
    }

    // 3. Migrate sensitive shop_settings (API keys, bot tokens, webhook secrets)
    const getSetting = db.prepare('SELECT value FROM shop_settings WHERE key = ?');
    const setSetting = db.prepare('UPDATE shop_settings SET value = ? WHERE key = ?');
    for (const key of ENCRYPTED_SETTING_KEYS) {
      const row = getSetting.get(key) as { value: string } | undefined;
      if (row?.value && !isEncryptedField(row.value)) {
        setSetting.run(encryptField(row.value), key);
      }
    }

    // 4. Migrate payment_notifications.message (contains customer phone & home address)
    const notifs = db
      .prepare('SELECT id, message FROM payment_notifications')
      .all() as { id: number; message: string }[];
    const updateNotif = db.prepare('UPDATE payment_notifications SET message = ? WHERE id = ?');
    for (const n of notifs) {
      if (n.message && !isEncryptedField(n.message)) {
        updateNotif.run(encryptField(n.message), n.id);
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('PII encryption migration error:', err);
  }
}

function initSchemaAndSeed(db: SQLiteDb): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'customer')) DEFAULT 'customer',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      short_desc TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      original_price INTEGER,
      unit TEXT NOT NULL DEFAULT 'Gói 250g',
      stock INTEGER NOT NULL DEFAULT 50,
      image_url TEXT NOT NULL,
      badge TEXT NOT NULL DEFAULT '',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      shelf_life TEXT NOT NULL DEFAULT 'Trong ngày',
      origin TEXT NOT NULL DEFAULT 'Làng Cốm Mễ Trì, Hà Nội',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_address TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT 'cod',
      status TEXT NOT NULL DEFAULT 'pending',
      total_amount INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      product_image TEXT NOT NULL,
      unit TEXT NOT NULL,
      price INTEGER NOT NULL,
      quantity INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shop_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const defaultSettings: [string, string][] = [
    ['bank_id', 'MB'],
    ['bank_name', 'MBBank (Ngân hàng Quân Đội)'],
    ['bank_account_no', '0946772668'],
    ['bank_account_name', 'COM ME TRI NOM'],
    ['zalo_phone', '0946772668'],
    ['hotline', '0946 772 668'],
    ['address', 'Làng Cốm Mễ Trì, Nam Từ Liêm, Hà Nội (Cơ sở gia truyền 20 năm)'],
    ['assistant_name', 'Bé Cốm Nốm — Trợ lý Cốm Mễ Trì'],
    ['gemini_api_key', ''],
    ['payment_webhook_secret', randomBytes(16).toString('hex')],
    ['zalo_webhook_url', ''],
    ['zalo_oa_access_token', ''],
    ['zalo_admin_user_id', ''],
    ['sepay_env', 'sandbox'],
    ['sepay_merchant_id', ''],
    ['sepay_secret_key', ''],
  ];

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO shop_settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of defaultSettings) {
    insertSetting.run(k, v);
  }

  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (userCount.cnt > 0) return;

  // Seed default Admin & Customer accounts
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, phone, address, password_hash, role)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const initialAdminEmail =
    (process.env.NOM_ADMIN_EMAIL || 'admin@nomhanoi.vn').trim().toLowerCase();
  const initialAdminPassword =
    (process.env.NOM_ADMIN_INITIAL_PASSWORD || '').trim() ||
    randomBytes(9).toString('base64url');

  if (!process.env.NOM_ADMIN_INITIAL_PASSWORD) {
    console.log(
      `[NỐM INIT] Đã khởi tạo tài khoản Admin (${initialAdminEmail}) với mật khẩu ngẫu nhiên lần đầu: ${initialAdminPassword}`
    );
  }

  insertUser.run(
    'Quản trị viên Nốm',
    initialAdminEmail,
    '',
    'Làng Cốm Mễ Trì, Nam Từ Liêm, Hà Nội',
    makeHash(initialAdminPassword),
    'admin'
  );

  const customerRes = insertUser.run(
    'Nguyễn Thu Hà',
    'khachhang@nomhanoi.vn',
    '0988123456',
    '36 Phan Đình Phùng, Ba Đình, Hà Nội',
    makeHash('Khach@123'),
    'customer'
  );

  insertUser.run(
    'Trần Minh Khôi',
    'minhkhoi@gmail.com',
    '0912345678',
    '18 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội',
    makeHash('Khach@123'),
    'customer'
  );

  // Seed Categories
  const insertCat = db.prepare(`
    INSERT INTO categories (name, slug, description, sort_order)
    VALUES (?, ?, ?, ?)
  `);

  const c1 = Number(
    insertCat.run(
      'Cốm Tươi Mễ Trì Truyền Thống',
      'com-tuoi',
      'Cốm non Mễ Trì gia truyền 20 năm giã tay mỗi sớm, gói trọn trong lá sen tươi thơm ngát.',
      1
    ).lastInsertRowid
  );
  const c2 = Number(
    insertCat.run(
      'Bánh & Quà Ngọt Từ Cốm',
      'banh-ngot-com',
      'Bánh cốm ít ngọt, cốm xào dừa non dẻo thơm chuẩn thức quà Hà thành.',
      2
    ).lastInsertRowid
  );
  const c3 = Number(
    insertCat.run(
      'Món Mặn & Xôi Cốm',
      'mon-man-xoi',
      'Chả cốm giò sống chiên vàng giòn, xôi cốm hạt sen dừa sợi dẻo bùi.',
      3
    ).lastInsertRowid
  );
  const c4 = Number(
    insertCat.run(
      'Cốm Sáng Tạo Gen Z',
      'com-sang-tao',
      'Mochi cốm phô mai, sữa chua cốm non và thức uống cốm hiện đại bắt vị giới trẻ.',
      4
    ).lastInsertRowid
  );
  const c5 = Number(
    insertCat.run(
      'Set Quà Biếu Thu Hà Nội',
      'set-qua-bieu',
      'Hộp quà thủ công tinh tế kết hợp cốm tươi, bánh cốm và trà sen Tây Hồ.',
      5
    ).lastInsertRowid
  );

  // Seed Products
  const insertProd = db.prepare(`
    INSERT INTO products (
      category_id, name, slug, short_desc, description, price, original_price,
      unit, stock, image_url, badge, is_featured, is_active, shelf_life, origin
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  const productsSeed = [
    [
      c1,
      'Cốm Non Mễ Trì Gói Lá Sen',
      'com-non-me-tri-goi-la-sen',
      'Hạt cốm nếp cái hoa vàng đầu vụ mỏng dẻo từ lò cốm gia truyền 20 năm tại Mễ Trì, ủ lá sen thơm dịu.',
      'Được làm trực tiếp tại lò cốm gia đình hơn 20 năm nghề ở Làng Cốm Mễ Trì từ những bông lúa nếp cái hoa vàng vừa khép sữa, rang nhỏ lửa và giã cối truyền thống 7 lần. Hạt cốm xanh ngọc tự nhiên, dẻo mềm, hậu ngọt thanh như sữa non, không phẩm màu, gói lá sen tươi buộc rơm nếp.',
      135000,
      155000,
      'Gói 500g',
      45,
      '/images/products/com-tuoi.jpg',
      'Gia truyền 20 năm',
      1,
      '2 ngày (ngăn mát) / 30 ngày (cấp đông)',
      'Làng Cốm Mễ Trì, Nam Từ Liêm, Hà Nội',
    ],
    [
      c1,
      'Cốm Lá Me Mễ Trì Đầu Mùa',
      'com-la-me-me-tri-dau-mua',
      'Phần cốm non mỏng bay như lá me, dẻo thơm bậc nhất trong mẻ cốm sớm nhà làm.',
      'Cốm lá me là phần tinh túy nhất bay ra trong quá trình sàng sảy mẻ cốm đầu mùa của lò cốm gia đình tại Mễ Trì. Hạt cốm cực mỏng, mềm tan ngay đầu lưỡi, thích hợp thưởng thức trực tiếp cùng chuối tiêu trứng cuốc và trà sen ấm.',
      115000,
      null,
      'Gói 300g',
      25,
      '/images/products/com-tuoi.jpg',
      'Đặc sản hiếm',
      1,
      '2 ngày (ngăn mát)',
      'Làng Cốm Mễ Trì, Nam Từ Liêm, Hà Nội',
    ],
    [
      c2,
      'Bánh Cốm Mễ Trì Ít Ngọt Nhà Làm',
      'banh-com-me-tri-it-ngot',
      'Vỏ cốm tươi Mễ Trì dẻo trong veo ôm trọn nhân đậu xanh dừa sợi giảm 35% đường.',
      'Công thức gia đình cải tiến cho khẩu vị hiện đại: vỏ bánh quết 100% từ cốm mộc Mễ Trì không pha bột, nhân đậu xanh đãi vỏ sên mịn cùng dừa non bào sợi và hương bưởi tự nhiên, ngọt thanh nhẹ nhàng không gắt.',
      90000,
      105000,
      'Hộp 10 chiếc',
      60,
      '/images/products/banh-com.jpg',
      'Ít ngọt',
      1,
      '4 ngày ở nhiệt độ phòng',
      'Làng Cốm Mễ Trì, Hà Nội',
    ],
    [
      c2,
      'Cốm Xào Dừa Non Đường Thốt Nốt',
      'com-xao-dua-non-thot-not',
      'Cốm tươi xào mềm dẻo với nước dừa tươi và sợi dừa non béo bùi.',
      'Cốm tươi được xào chậm trên chảo gang cùng nước dừa xiêm và một chút đường thốt nốt tạo vị ngọt dịu ấm. Rắc thêm dừa non thái sợi trắng ngần, ăn dẻo quánh quyện vị béo thanh.',
      82000,
      null,
      'Hộp 300g',
      35,
      '/images/products/banh-com.jpg',
      'Được yêu thích',
      0,
      '2 ngày',
      'Bếp thủ công Nốm, Hà Nội',
    ],
    [
      c3,
      'Chả Cốm Giò Sống Ước Lễ',
      'cha-com-gio-song-uoc-le',
      'Miếng chả vàng ruộm bên ngoài, bên trong dẻo ngọt thịt nạc vai và hạt cốm xanh.',
      'Kết hợp giò sống quết tay chuẩn làng nghề Ước Lễ với thịt nạc dăm tươi và 30% cốm non Mễ Trì nhà làm. Hấp chín giữ trọn độ ngọt trước khi sơ chế, khi chiên lên lớp vỏ giòn thơm, hạt cốm nở dẻo bùi cực cuốn khi ăn kèm bún đậu hoặc cơm nóng.',
      145000,
      165000,
      'Gói 500g (Hút chân không)',
      80,
      '/images/products/cha-com.jpg',
      'Bán chạy',
      1,
      '7 ngày (ngăn mát) / 60 ngày (ngăn đông)',
      'Làng Cốm Mễ Trì, Hà Nội',
    ],
    [
      c3,
      'Xôi Cốm Hạt Sen Dừa Sợi Tươi',
      'xoi-com-hat-sen-dua-soi',
      'Xôi cốm đồ chín tới tơi dẻo, quyện đậu xanh đồ tơi, hạt sen bở và dừa non.',
      'Món quà sáng kinh điển của mùa thu Hà Nội: cốm non đồ hơi vừa chín để hạt còn nguyên sắc xanh, trộn khéo cùng đậu xanh cà bung tơi, hạt sen Huế ninh mềm và dừa tươi nạo sợi thơm lừng.',
      68000,
      null,
      'Hộp 350g (Gói lá sen)',
      40,
      '/images/products/xoi-com.jpg',
      'Làm mới mỗi sáng',
      1,
      'Trong ngày',
      'Bếp thủ công Nốm, Hà Nội',
    ],
    [
      c4,
      'Mochi Cốm Non Kem Phô Mai Sữa Dừa',
      'mochi-com-non-kem-pho-mai',
      'Vỏ mochi cốm non mềm mịn bọc kem creamcheese mát lạnh và nhân cốm tươi.',
      'Sự giao thoa hoàn hảo giữa cốm Hà Nội và bánh ngọt hiện đại: lớp vỏ mochi xanh cốm dẻo mát, bên trong là lớp kem phô mai sữa dừa béo nhẹ cùng lõi đậu xanh cốm non, cực bắt miệng khi dùng lạnh.',
      95000,
      110000,
      'Hộp 6 viên',
      50,
      '/images/products/mochi-com.jpg',
      'Gen Z mê',
      1,
      '3 ngày (bảo quản lạnh 2–6°C)',
      'Nốm Pastry Lab',
    ],
    [
      c4,
      'Sữa Chua Cốm Non & Cốm Rang Giòn',
      'sua-chua-com-non-rang-gion',
      'Sữa chua lên men tự nhiên ăn kèm sốt cốm non dẻo và topping cốm rang giòn rụm.',
      'Vị chua thanh mát của sữa chua nhà làm hòa quyện cùng lớp cốm non dẻo ngọt bên dưới và túi topping cốm rang phồng giòn tan rắc lên trên — món ăn vặt healthy, tươi mới mỗi chiều.',
      59000,
      null,
      'Set 2 hũ thủy tinh',
      45,
      '/images/products/mochi-com.jpg',
      'Mới ra mắt',
      0,
      '4 ngày (ngăn mát)',
      'Nốm Pastry Lab',
    ],
    [
      c5,
      'Set Quà "Thu Hà Nội" Tinh Tuyển',
      'set-qua-thu-ha-noi',
      'Hộp mây tre đan gồm Cốm tươi lá sen 300g, 6 Bánh cốm ít ngọt & Hũ trà sen.',
      'Thiết kế hộp quà giao thoa nét truyền thống Hà thành và thẩm mỹ đương đại trẻ trung. Bên trong gồm 1 gói cốm non Mễ Trì gia truyền gói lá sen 300g, 6 bánh cốm Mễ Trì ít ngọt, 1 hũ trà ướp bông sen Tây Hồ 30g và thiệp viết tay theo yêu cầu.',
      389000,
      430000,
      'Hộp quà mây tre',
      30,
      '/images/products/set-qua.jpg',
      'Quà biếu',
      1,
      'Theo từng món trong hộp',
      'Nốm Gift Collection',
    ],
    [
      c5,
      'Set Quà "Thức Quà Kinh Kỳ" Đoàn Viên',
      'set-qua-thuc-qua-kinh-ky',
      'Trọn bộ đặc sản cốm: Cốm non 500g, Bánh cốm, Chả cốm, Xôi cốm & Trà sen thượng hạng.',
      'Phiên bản quà biếu cao cấp nhất của Nốm dành tặng đối tác, người thân dịp lễ Tết & mùa thu. Đóng gói chỉn chu trong hộp cứng sang trọng tông xanh cốm nhũ vàng lúa cùng túi xách đồng bộ.',
      590000,
      650000,
      'Hộp quà lớn cao cấp',
      20,
      '/images/products/set-qua.jpg',
      'Cao cấp',
      0,
      'Theo từng món trong hộp',
      'Nốm Gift Collection',
    ],
  ];

  const insertedProdIds: number[] = [];
  for (const p of productsSeed) {
    const res = insertProd.run(...p);
    insertedProdIds.push(Number(res.lastInsertRowid));
  }

  // Seed 2 realistic sample orders for Admin dashboard & Customer history
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_code, user_id, customer_name, customer_phone, customer_address,
      note, payment_method, status, total_amount
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertItem = db.prepare(`
    INSERT INTO order_items (
      order_id, product_id, product_name, product_image, unit, price, quantity
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const custId = Number(customerRes.lastInsertRowid);
  const o1 = Number(
    insertOrder.run(
      'NOM-1024',
      custId,
      'Nguyễn Thu Hà',
      '0988123456',
      '36 Phan Đình Phùng, Ba Đình, Hà Nội',
      'Gói kèm thiệp chúc mừng mùa thu giúp mình nhé!',
      'banking',
      'completed',
      524000
    ).lastInsertRowid
  );
  insertItem.run(o1, insertedProdIds[0], 'Cốm Non Mễ Trì Gói Lá Sen', '/images/products/com-tuoi.jpg', 'Gói 500g', 135000, 1);
  insertItem.run(o1, insertedProdIds[8], 'Set Quà "Thu Hà Nội" Tinh Tuyển', '/images/products/set-qua.jpg', 'Hộp quà mây tre', 389000, 1);

  const o2 = Number(
    insertOrder.run(
      'NOM-1025',
      custId,
      'Nguyễn Thu Hà',
      '0988123456',
      '36 Phan Đình Phùng, Ba Đình, Hà Nội',
      'Giao giờ hành chính buổi sáng',
      'cod',
      'pending',
      240000
    ).lastInsertRowid
  );
  insertItem.run(o2, insertedProdIds[4], 'Chả Cốm Giò Sống Ước Lễ', '/images/products/cha-com.jpg', 'Gói 500g (Hút chân không)', 145000, 1);
  insertItem.run(o2, insertedProdIds[6], 'Mochi Cốm Non Kem Phô Mai Sữa Dừa', '/images/products/mochi-com.jpg', 'Hộp 6 viên', 95000, 1);
}
