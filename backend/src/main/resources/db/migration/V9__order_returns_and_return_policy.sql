-- =============================================================================
-- V9: Order Returns / Refunds and Editable Return Policy per Tenant
-- =============================================================================

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS return_reason TEXT;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS returned_at TIMESTAMPTZ;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS restocked_on_return BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS return_policy TEXT;
