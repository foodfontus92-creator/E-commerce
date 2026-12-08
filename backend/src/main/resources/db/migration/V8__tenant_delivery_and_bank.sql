-- =============================================================================
-- V8: Configurable Delivery Days & Bank Transfer Info per Tenant
-- =============================================================================

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS delivery_days_label VARCHAR(120);

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS delivery_days_of_week VARCHAR(30);

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS bank_transfer_info TEXT;
