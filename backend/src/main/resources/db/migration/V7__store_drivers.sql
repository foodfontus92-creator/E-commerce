-- =============================================================================
-- V7: Registered Store Drivers per Tenant
-- =============================================================================

CREATE TABLE IF NOT EXISTS store_drivers (
    id           UUID PRIMARY KEY,
    tenant_id    BIGINT NOT NULL REFERENCES tenants(id),
    name         VARCHAR(100) NOT NULL,
    phone        VARCHAR(30) NOT NULL,
    vehicle_info VARCHAR(150),
    active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_drivers_tenant_active
    ON store_drivers (tenant_id, active);
