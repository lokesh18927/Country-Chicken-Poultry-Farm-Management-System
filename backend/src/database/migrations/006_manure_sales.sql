-- Separate Manure Sales module table

CREATE TABLE IF NOT EXISTS manure_sales (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  total_bags INTEGER NOT NULL CHECK (total_bags > 0),
  price_per_bag REAL NOT NULL CHECK (price_per_bag >= 0),
  total_amount REAL NOT NULL CHECK (total_amount >= 0),
  sale_date TEXT NOT NULL,
  payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'pending')),
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_manure_sales_tenant_farm_date
  ON manure_sales(tenant_id, farm_id, sale_date DESC, created_at DESC);
