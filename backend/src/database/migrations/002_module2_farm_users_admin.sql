-- Module 2: Farm Profiles, Tenant/Member Management & Platform Super-Admin

-- Additive-only changes; Module 1 tables and rows are untouched.
ALTER TABLE memberships ADD COLUMN invited_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE memberships ADD COLUMN status_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_memberships_tenant_status ON memberships(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_memberships_tenant_role ON memberships(tenant_id, role);
CREATE INDEX IF NOT EXISTS idx_farms_tenant_created ON farms(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_tenant ON auth_sessions(active_tenant_id);
