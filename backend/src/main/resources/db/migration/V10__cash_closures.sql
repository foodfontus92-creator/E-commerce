-- =============================================================================
-- V10: Daily Cash Closures per Tenant
-- =============================================================================

CREATE TABLE IF NOT EXISTS cash_closures (
    id                 UUID PRIMARY KEY,
    tenant_id          BIGINT NOT NULL REFERENCES tenants(id),
    closure_date       DATE NOT NULL,
    period_start       TIMESTAMPTZ NOT NULL,
    period_end         TIMESTAMPTZ NOT NULL,
    total_sales        BIGINT NOT NULL DEFAULT 0,
    total_returns      BIGINT NOT NULL DEFAULT 0,
    net_total          BIGINT NOT NULL DEFAULT 0,
    orders_count       INTEGER NOT NULL DEFAULT 0,
    breakdown_json     TEXT NOT NULL DEFAULT '{}',
    notes              TEXT,
    closed_by_user_id  UUID,
    closed_by_email    VARCHAR(180),
    closed_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_cash_closures_tenant_date UNIQUE (tenant_id, closure_date)
);

CREATE INDEX IF NOT EXISTS idx_cash_closures_tenant_date
    ON cash_closures (tenant_id, closure_date);
