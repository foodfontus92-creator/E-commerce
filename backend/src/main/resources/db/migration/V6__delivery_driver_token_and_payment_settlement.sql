-- =============================================================================
-- V6: Driver Delivery Confirmation Token, Timestamps & COD Payment Settlement
-- =============================================================================

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS delivery_token VARCHAR(64);

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS delivery_confirmed_by VARCHAR(120);

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_delivery_token
    ON orders (delivery_token)
    WHERE delivery_token IS NOT NULL;

UPDATE tenants
SET whatsapp_number = REPLACE(whatsapp_number, '&#43;', '+')
WHERE whatsapp_number LIKE '%&#43;%';
