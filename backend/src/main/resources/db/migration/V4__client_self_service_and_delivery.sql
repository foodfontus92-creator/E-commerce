-- =============================================================================
-- V4: Client Self-Service Control + Delivery Tracking & Driver Assignment
-- =============================================================================

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS allow_client_admin BOOLEAN NOT NULL DEFAULT TRUE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM tenants WHERE slug = 'patitas')
       AND NOT EXISTS (SELECT 1 FROM tenants WHERE slug = 'el-leon') THEN
        UPDATE tenants SET slug = 'el-leon' WHERE slug = 'patitas';
    END IF;
END $$;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS delivery_status VARCHAR(30) NOT NULL DEFAULT 'PENDING';
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS driver_name VARCHAR(100);
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS driver_phone VARCHAR(30);
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS delivery_notes TEXT;
