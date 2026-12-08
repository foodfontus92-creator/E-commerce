-- =============================================================================
-- V5: Security Hardening (enabled/password_changed_at/audit_logs), Roles,
--     Store Categories & Promotional Coupons
-- =============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(40);

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS discount_clp INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS categories (
    id          UUID PRIMARY KEY,
    tenant_id   BIGINT NOT NULL REFERENCES tenants(id),
    name        VARCHAR(100) NOT NULL,
    slug        VARCHAR(120) NOT NULL,
    description TEXT,
    active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_categories_tenant_slug UNIQUE (tenant_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_categories_tenant_active
    ON categories (tenant_id, active);

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES categories(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS coupons (
    id             UUID PRIMARY KEY,
    tenant_id      BIGINT NOT NULL REFERENCES tenants(id),
    code           VARCHAR(40) NOT NULL,
    description    VARCHAR(200),
    discount_type  VARCHAR(20) NOT NULL,
    discount_value INTEGER NOT NULL,
    min_order_clp  INTEGER NOT NULL DEFAULT 0,
    max_uses       INTEGER,
    current_uses   INTEGER NOT NULL DEFAULT 0,
    valid_from     TIMESTAMPTZ,
    valid_until    TIMESTAMPTZ,
    active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_coupons_tenant_code UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_coupons_tenant_code
    ON coupons (tenant_id, code);

CREATE TABLE IF NOT EXISTS audit_logs (
    id            BIGSERIAL PRIMARY KEY,
    tenant_id     BIGINT,
    actor_email   VARCHAR(180),
    action        VARCHAR(60) NOT NULL,
    target_entity VARCHAR(60),
    target_id     VARCHAR(120),
    details       TEXT,
    ip_address    VARCHAR(64),
    timestamp     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp
    ON audit_logs (timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_timestamp
    ON audit_logs (tenant_id, timestamp DESC);
