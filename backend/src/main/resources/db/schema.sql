-- =============================================================================
-- Patitas & Nutrición Chile - Esquema Relacional Normalizado (PostgreSQL 16)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Principio de mínimo privilegio: revocar permisos implícitos públicos en esquema
REVOKE ALL ON SCHEMA public FROM PUBLIC;

CREATE SEQUENCE IF NOT EXISTS order_number_seq START WITH 1 INCREMENT BY 1;

-- -----------------------------------------------------------------------------
-- 1. USERS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name       VARCHAR(150) NOT NULL,
    email           VARCHAR(180) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    phone_whatsapp  VARCHAR(20)  NOT NULL,
    role            VARCHAR(30)  NOT NULL CHECK (role IN ('ROLE_CUSTOMER', 'ROLE_ADMIN')),
    address         VARCHAR(255),
    commune         VARCHAR(100),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

-- -----------------------------------------------------------------------------
-- 2. PRODUCTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(180) NOT NULL,
    slug        VARCHAR(200) NOT NULL UNIQUE,
    description TEXT         NOT NULL,
    pet_type    VARCHAR(20)  NOT NULL CHECK (pet_type IN ('DOG', 'CAT')),
    life_stage  VARCHAR(20)  NOT NULL CHECK (life_stage IN ('PUPPY', 'ADULT', 'SENIOR')),
    food_type   VARCHAR(20)  NOT NULL CHECK (food_type IN ('DRY', 'WET', 'BARF', 'SNACKS')),
    brand       VARCHAR(100) NOT NULL,
    image_url   VARCHAR(500) NOT NULL,
    active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_slug ON products (slug);
CREATE INDEX IF NOT EXISTS idx_products_filters ON products (active, pet_type, life_stage, food_type);

-- -----------------------------------------------------------------------------
-- 3. PRODUCT VARIANTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_variants (
    id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id                   UUID          NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    weight_kg                    NUMERIC(6, 2) NOT NULL CHECK (weight_kg > 0),
    sku                          VARCHAR(80)   NOT NULL UNIQUE,
    price_clp                    INTEGER       NOT NULL CHECK (price_clp > 0),
    subscription_discount_percent INTEGER      NOT NULL DEFAULT 10 CHECK (subscription_discount_percent BETWEEN 0 AND 50),
    stock                        INTEGER       NOT NULL DEFAULT 0 CHECK (stock >= 0),
    created_at                   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at                   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_variants_product_id ON product_variants (product_id);
CREATE INDEX IF NOT EXISTS idx_variants_sku ON product_variants (sku);

-- -----------------------------------------------------------------------------
-- 4. ORDERS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number            VARCHAR(40)  NOT NULL UNIQUE,
    user_id                 UUID         REFERENCES users(id) ON DELETE SET NULL,
    customer_name           VARCHAR(150) NOT NULL,
    customer_email          VARCHAR(180) NOT NULL,
    customer_whatsapp       VARCHAR(20)  NOT NULL,
    shipping_address        VARCHAR(255),
    commune                 VARCHAR(100),
    delivery_type           VARCHAR(30)  NOT NULL CHECK (delivery_type IN ('DELIVERY', 'STORE_PICKUP')),
    scheduled_delivery_date DATE         NOT NULL,
    delivery_time_window    VARCHAR(40)  NOT NULL,
    subtotal_clp            INTEGER      NOT NULL CHECK (subtotal_clp >= 0),
    shipping_cost_clp       INTEGER      NOT NULL CHECK (shipping_cost_clp >= 0),
    total_clp               INTEGER      NOT NULL CHECK (total_clp >= 0),
    order_status            VARCHAR(30)  NOT NULL CHECK (order_status IN (
        'CREATED', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'
    )),
    guest_access_token_hash VARCHAR(64),
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_order_number ON orders (order_number);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_delivery_schedule ON orders (delivery_type, scheduled_delivery_date, order_status);

-- -----------------------------------------------------------------------------
-- 5. ORDER ITEMS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    variant_id      UUID        NOT NULL REFERENCES product_variants(id),
    quantity        INTEGER     NOT NULL CHECK (quantity > 0),
    unit_price_clp  INTEGER     NOT NULL CHECK (unit_price_clp >= 0),
    is_subscription BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_variant_id ON order_items (variant_id);

-- -----------------------------------------------------------------------------
-- 6. PAYMENT TRANSACTIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_transactions (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id             UUID         NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    payment_method       VARCHAR(30)  NOT NULL CHECK (payment_method IN (
        'WEBPAY_PLUS', 'BANK_TRANSFER', 'CASH_ON_DELIVERY', 'POS_ON_DELIVERY', 'DIGITAL_WALLET'
    )),
    status               VARCHAR(30)  NOT NULL CHECK (status IN (
        'PENDING', 'APPROVED', 'REJECTED', 'AWAITING_VERIFICATION'
    )),
    amount_clp           INTEGER      NOT NULL CHECK (amount_clp >= 0),
    webpay_token         VARCHAR(255),
    authorization_code   VARCHAR(60),
    payment_type_code    VARCHAR(20),
    installments_number  INTEGER,
    card_number          VARCHAR(30),
    transfer_receipt_url VARCHAR(500),
    wallet_provider      VARCHAR(40),
    transaction_date     TIMESTAMPTZ,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payment_transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_webpay_token ON payment_transactions (webpay_token);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payment_transactions (status);

-- -----------------------------------------------------------------------------
-- 7. SUBSCRIPTIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subscriptions (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    variant_id             UUID        NOT NULL REFERENCES product_variants(id),
    frequency_days         INTEGER     NOT NULL DEFAULT 30 CHECK (frequency_days > 0),
    preferred_delivery_day VARCHAR(20) NOT NULL CHECK (preferred_delivery_day IN ('MONDAY', 'WEDNESDAY', 'FRIDAY')),
    next_billing_date      DATE        NOT NULL,
    active                 BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_active_billing ON subscriptions (active, next_billing_date);
