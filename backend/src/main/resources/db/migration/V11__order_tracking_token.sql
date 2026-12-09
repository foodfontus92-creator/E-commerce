-- =============================================================================
-- V11: Public Order Tracking Token (UUID)
-- =============================================================================

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS tracking_token UUID;

UPDATE orders
SET tracking_token = gen_random_uuid()
WHERE tracking_token IS NULL;

ALTER TABLE orders
    ALTER COLUMN tracking_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_tracking_token
    ON orders (tracking_token);
