-- =============================================================================
-- V2: Multi-Tenant SaaS Architecture (Shared Database, Shared Schema)
-- =============================================================================

CREATE TABLE IF NOT EXISTS tenants (
    id                   BIGSERIAL    PRIMARY KEY,
    slug                 VARCHAR(60)  NOT NULL UNIQUE,
    name                 VARCHAR(120) NOT NULL,
    custom_domain        VARCHAR(180) UNIQUE,
    whatsapp_number      VARCHAR(30),
    primary_color        VARCHAR(20)  DEFAULT '#10b981',
    logo_url             TEXT,
    active               BOOLEAN      NOT NULL DEFAULT TRUE,
    plan                 VARCHAR(30)  NOT NULL DEFAULT 'PRO',
    webpay_commerce_code VARCHAR(50),
    webpay_api_key       VARCHAR(120),
    webpay_env           VARCHAR(20)  DEFAULT 'TEST',
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

INSERT INTO tenants (slug, name, whatsapp_number, primary_color, active, plan, webpay_env)
VALUES ('patitas', 'Patitas Pet Shop', '+56987654321', '#4A6B5D', TRUE, 'PRO', 'TEST')
ON CONFLICT (slug) DO NOTHING;

DO $$
DECLARE
    default_tenant_id BIGINT;
BEGIN
    SELECT id INTO default_tenant_id FROM tenants WHERE slug = 'patitas' LIMIT 1;

    -- 1. Agregar tenant_id (y guest_access_token_hash si viene de BD legacy)
    ALTER TABLE users ADD COLUMN IF NOT EXISTS tenant_id BIGINT REFERENCES tenants(id);
    ALTER TABLE products ADD COLUMN IF NOT EXISTS tenant_id BIGINT REFERENCES tenants(id);
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS tenant_id BIGINT REFERENCES tenants(id);
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS guest_access_token_hash VARCHAR(64);
    ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS tenant_id BIGINT REFERENCES tenants(id);

    -- 2. Backfill de datos existentes al tenant 'patitas'
    UPDATE users SET tenant_id = default_tenant_id WHERE tenant_id IS NULL;
    UPDATE products SET tenant_id = default_tenant_id WHERE tenant_id IS NULL;
    UPDATE orders SET tenant_id = default_tenant_id WHERE tenant_id IS NULL;
    UPDATE subscriptions SET tenant_id = default_tenant_id WHERE tenant_id IS NULL;

    -- 3. Forzar NOT NULL
    ALTER TABLE users ALTER COLUMN tenant_id SET NOT NULL;
    ALTER TABLE products ALTER COLUMN tenant_id SET NOT NULL;
    ALTER TABLE orders ALTER COLUMN tenant_id SET NOT NULL;
    ALTER TABLE subscriptions ALTER COLUMN tenant_id SET NOT NULL;

    -- 4. Actualizar CHECK constraint de users.role para incluir ROLE_SUPER_ADMIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check' AND conrelid = 'users'::regclass) THEN
        ALTER TABLE users DROP CONSTRAINT users_role_check;
    END IF;
    ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('ROLE_CUSTOMER', 'ROLE_ADMIN', 'ROLE_SUPER_ADMIN'));

    -- 5. Reemplazar constraints UNIQUE globales por UNIQUE compuestas por tenant
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email_key' AND conrelid = 'users'::regclass) THEN
        ALTER TABLE users DROP CONSTRAINT users_email_key;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_users_tenant_email' AND conrelid = 'users'::regclass) THEN
        ALTER TABLE users ADD CONSTRAINT uq_users_tenant_email UNIQUE (tenant_id, email);
    END IF;

    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_slug_key' AND conrelid = 'products'::regclass) THEN
        ALTER TABLE products DROP CONSTRAINT products_slug_key;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_products_tenant_slug' AND conrelid = 'products'::regclass) THEN
        ALTER TABLE products ADD CONSTRAINT uq_products_tenant_slug UNIQUE (tenant_id, slug);
    END IF;

    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_order_number_key' AND conrelid = 'orders'::regclass) THEN
        ALTER TABLE orders DROP CONSTRAINT orders_order_number_key;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_orders_tenant_order_number' AND conrelid = 'orders'::regclass) THEN
        ALTER TABLE orders ADD CONSTRAINT uq_orders_tenant_order_number UNIQUE (tenant_id, order_number);
    END IF;
END $$;

-- 6. Índices compuestos por tenant_id
CREATE INDEX IF NOT EXISTS idx_users_tenant_email ON users (tenant_id, email);
CREATE INDEX IF NOT EXISTS idx_products_tenant_slug ON products (tenant_id, slug);
CREATE INDEX IF NOT EXISTS idx_products_tenant_filters ON products (tenant_id, active, pet_type, life_stage, food_type);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_number ON orders (tenant_id, order_number);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_user ON orders (tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_orders_tenant_schedule ON orders (tenant_id, delivery_type, scheduled_delivery_date, order_status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_tenant_user ON subscriptions (tenant_id, user_id);
