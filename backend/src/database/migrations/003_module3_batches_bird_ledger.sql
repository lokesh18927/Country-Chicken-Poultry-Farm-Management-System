-- Module 3: Flock Batches & Append-Only Bird Stock Ledger

CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  batch_code TEXT NOT NULL,
  breed TEXT NOT NULL,
  placement_date TEXT NOT NULL,
  opening_quantity INTEGER NOT NULL CHECK (opening_quantity > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  closed_date TEXT,
  notes TEXT,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, batch_code)
);

CREATE TABLE IF NOT EXISTS bird_stock_transactions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'placement',
    'purchase',
    'mortality',
    'sale',
    'transfer_out',
    'transfer_in',
    'adjustment'
  )),
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  signed_delta INTEGER NOT NULL,
  tx_date TEXT NOT NULL,
  sex_category TEXT CHECK (sex_category IN ('mixed', 'female', 'male', 'chick')),
  source_or_destination TEXT,
  transfer_group_id TEXT,
  reason TEXT NOT NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS batch_audit_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  batch_id TEXT REFERENCES batches(id) ON DELETE SET NULL,
  actor_user_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  reason TEXT,
  before_count INTEGER,
  after_count INTEGER,
  request_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_batches_tenant_farm_status
  ON batches(tenant_id, farm_id, status);
CREATE INDEX IF NOT EXISTS idx_bird_tx_tenant_batch_date
  ON bird_stock_transactions(tenant_id, batch_id, tx_date, created_at);
CREATE INDEX IF NOT EXISTS idx_bird_tx_transfer_group
  ON bird_stock_transactions(transfer_group_id);
CREATE INDEX IF NOT EXISTS idx_batch_audit_tenant_batch
  ON batch_audit_events(tenant_id, batch_id, created_at);
