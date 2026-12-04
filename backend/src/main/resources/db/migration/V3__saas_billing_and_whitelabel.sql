-- =============================================================================
-- V3: White-Label Storefront Copy + SaaS Licensing & Payment Tracking
-- =============================================================================

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS tagline VARCHAR(120);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS hero_title VARCHAR(180);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS hero_subtitle TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS hero_image_url TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS announcement_bar VARCHAR(200);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS monthly_fee_clp NUMERIC(12,2) NOT NULL DEFAULT 29990;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS billing_status VARCHAR(20) NOT NULL DEFAULT 'PAID';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS next_billing_date DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '30 days');
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS grace_days INTEGER NOT NULL DEFAULT 3;

-- Conservar textos de portada existentes únicamente para el tenant 'patitas'
UPDATE tenants
SET
    tagline = COALESCE(tagline, 'Nutrición Real · Chile'),
    announcement_bar = COALESCE(announcement_bar, 'Despachos programados · Envío gratis sobre $45.000 CLP'),
    hero_title = COALESCE(hero_title, 'Nutrición real y fresca directo a su plato'),
    hero_subtitle = COALESCE(hero_subtitle, 'Alimento súper premium, dieta BARF congelada y snacks naturales para perros y gatos. Suscríbete mensualmente con hasta 15% de descuento y paga seguro con Webpay Plus.'),
    hero_image_url = COALESCE(hero_image_url, 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&w=900&q=80')
WHERE slug = 'patitas';

CREATE TABLE IF NOT EXISTS tenant_payments (
    id             BIGSERIAL      PRIMARY KEY,
    tenant_id      BIGINT         NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    amount_clp     NUMERIC(12,2)  NOT NULL,
    payment_method VARCHAR(40)    NOT NULL,
    reference_code VARCHAR(100),
    period_start   DATE           NOT NULL,
    period_end     DATE           NOT NULL,
    notes          TEXT,
    recorded_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_payments_tenant_recorded
    ON tenant_payments (tenant_id, recorded_at DESC);
