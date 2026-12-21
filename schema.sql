CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  price_kurus INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  stock INTEGER NOT NULL DEFAULT 0,
  track_stock INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_active_order ON products(active,sort_order);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  items_json TEXT NOT NULL,
  subtotal REAL NOT NULL,
  discount REAL NOT NULL,
  shipping REAL NOT NULL,
  total REAL NOT NULL,
  iyzico_token TEXT UNIQUE,
  payment_id TEXT,
  payment_items_json TEXT NOT NULL DEFAULT '[]',
  refunds_json TEXT NOT NULL DEFAULT '[]',
  refund_status TEXT NOT NULL DEFAULT 'none',
  refunded_total REAL NOT NULL DEFAULT 0,
  refunded_at TEXT,
  shipping_company TEXT,
  tracking_number TEXT,
  tracking_url TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status,created_at);

CREATE TABLE IF NOT EXISTS chat_rate_limits (
  ip_hash TEXT PRIMARY KEY,
  window_minute INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_chat_rate_window ON chat_rate_limits(window_minute);
