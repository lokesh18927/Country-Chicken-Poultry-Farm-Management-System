-- Module 4 (Final Module): Health, Reminders, Inventory, Hydroponics, Eggs, Contacts, Sales, Finance, Reports & Notifications

CREATE TABLE IF NOT EXISTS health_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  event_date TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('vaccination', 'deworming', 'supplement', 'observation')),
  title TEXT NOT NULL,
  notes TEXT NOT NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS farm_reminders (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  batch_id TEXT REFERENCES batches(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('vaccination', 'fodder_harvest', 'stock_check', 'general')),
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rescheduled')),
  reschedule_reason TEXT,
  completed_at TEXT,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('feed', 'hydroponic', 'vegetables', 'medicine')),
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  reorder_level REAL NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  unit_cost REAL NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  batch_number TEXT,
  expiry_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, farm_id, category, name)
);

CREATE TABLE IF NOT EXISTS inventory_transactions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('feed', 'hydroponic', 'vegetables', 'medicine')),
  type TEXT NOT NULL CHECK (type IN ('purchase', 'issue', 'adjustment', 'production_output')),
  quantity REAL NOT NULL CHECK (quantity > 0),
  signed_delta REAL NOT NULL,
  unit TEXT NOT NULL,
  rate REAL NOT NULL DEFAULT 0 CHECK (rate >= 0),
  total_cost REAL NOT NULL DEFAULT 0,
  tx_date TEXT NOT NULL,
  batch_id TEXT REFERENCES batches(id) ON DELETE SET NULL,
  supplier_id TEXT,
  reason TEXT,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hydroponic_batches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  batch_code TEXT NOT NULL,
  grain_type TEXT NOT NULL,
  raw_input_kg REAL NOT NULL CHECK (raw_input_kg > 0),
  expected_yield_kg REAL NOT NULL CHECK (expected_yield_kg > 0),
  actual_yield_kg REAL CHECK (actual_yield_kg IS NULL OR actual_yield_kg >= 0),
  issued_kg REAL NOT NULL DEFAULT 0 CHECK (issued_kg >= 0),
  seed_cost REAL NOT NULL DEFAULT 0 CHECK (seed_cost >= 0),
  start_date TEXT NOT NULL,
  expected_ready_date TEXT NOT NULL,
  ready_date TEXT,
  status TEXT NOT NULL DEFAULT 'growing' CHECK (status IN ('growing', 'ready', 'depleted')),
  linked_item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, farm_id, batch_code)
);

CREATE TABLE IF NOT EXISTS egg_collections (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  collection_date TEXT NOT NULL,
  grade TEXT NOT NULL CHECK (grade IN ('standard', 'large', 'pullet', 'hatching')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS egg_adjustments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  adjustment_date TEXT NOT NULL,
  grade TEXT NOT NULL CHECK (grade IN ('standard', 'large', 'pullet', 'hatching')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  reason TEXT NOT NULL CHECK (reason IN ('broken', 'damaged', 'self_consumed', 'reconciliation')),
  notes TEXT NOT NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('customer', 'supplier')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  gst_or_note TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoice_sequences (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  next_seq INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, farm_id)
);

CREATE TABLE IF NOT EXISTS sales_invoices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  sale_type TEXT NOT NULL CHECK (sale_type IN ('eggs', 'birds')),
  sale_date TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  egg_grade TEXT CHECK (egg_grade IS NULL OR egg_grade IN ('standard', 'large', 'pullet', 'hatching')),
  batch_id TEXT REFERENCES batches(id) ON DELETE SET NULL,
  batch_code TEXT,
  bird_sale_method TEXT CHECK (bird_sale_method IS NULL OR bird_sale_method IN ('count', 'weight')),
  weight_kg REAL CHECK (weight_kg IS NULL OR weight_kg > 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_label TEXT NOT NULL,
  rate REAL NOT NULL CHECK (rate >= 0),
  discount REAL NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total_amount REAL NOT NULL CHECK (total_amount >= 0),
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'bank_transfer', 'credit')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'pending', 'failed')),
  payment_reference TEXT,
  invoice_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (invoice_status IN ('confirmed', 'cancelled')),
  cancellation_reason TEXT,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, idempotency_key),
  UNIQUE (tenant_id, farm_id, invoice_number)
);

CREATE TABLE IF NOT EXISTS financial_entries (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income', 'reversal')),
  category TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  amount REAL NOT NULL,
  payment_mode TEXT NOT NULL CHECK (payment_mode IN ('cash', 'upi', 'bank_transfer', 'credit')),
  batch_id TEXT REFERENCES batches(id) ON DELETE SET NULL,
  reference_id TEXT,
  description TEXT NOT NULL,
  reason TEXT,
  reversed_entry_id TEXT REFERENCES financial_entries(id) ON DELETE SET NULL,
  is_reversed INTEGER NOT NULL DEFAULT 0 CHECK (is_reversed IN (0, 1)),
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  category TEXT NOT NULL CHECK (category IN ('low_stock', 'expired_medicine', 'vaccination_due', 'payment_pending', 'system')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  dismissed INTEGER NOT NULL DEFAULT 0 CHECK (dismissed IN (0, 1)),
  source_key TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_health_events_tenant_farm_date ON health_events(tenant_id, farm_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_reminders_tenant_farm_due ON farm_reminders(tenant_id, farm_id, due_date, status);
CREATE INDEX IF NOT EXISTS idx_inv_items_tenant_farm_cat ON inventory_items(tenant_id, farm_id, category);
CREATE INDEX IF NOT EXISTS idx_inv_tx_tenant_item_date ON inventory_transactions(tenant_id, item_id, tx_date DESC);
CREATE INDEX IF NOT EXISTS idx_hydro_tenant_farm_status ON hydroponic_batches(tenant_id, farm_id, status);
CREATE INDEX IF NOT EXISTS idx_egg_col_tenant_farm_date ON egg_collections(tenant_id, farm_id, collection_date DESC);
CREATE INDEX IF NOT EXISTS idx_egg_adj_tenant_farm_date ON egg_adjustments(tenant_id, farm_id, adjustment_date DESC);
CREATE INDEX IF NOT EXISTS idx_contacts_tenant_farm_kind ON contacts(tenant_id, farm_id, kind);
CREATE INDEX IF NOT EXISTS idx_sales_tenant_farm_date ON sales_invoices(tenant_id, farm_id, sale_date DESC);
CREATE INDEX IF NOT EXISTS idx_fin_tenant_farm_date ON financial_entries(tenant_id, farm_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_fin_ref ON financial_entries(tenant_id, reference_id);
CREATE INDEX IF NOT EXISTS idx_notif_tenant_farm_state ON notifications(tenant_id, farm_id, dismissed, is_read);
