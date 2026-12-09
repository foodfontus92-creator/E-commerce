CREATE TABLE IF NOT EXISTS catalog_tags (
                                            id UUID PRIMARY KEY,
                                            tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    group_name VARCHAR(80) NOT NULL,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) NOT NULL,
    display_order INT NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_catalog_tags_tenant_slug UNIQUE (tenant_id, slug)
    );

CREATE INDEX IF NOT EXISTS idx_catalog_tags_tenant ON catalog_tags(tenant_id);

CREATE TABLE IF NOT EXISTS product_tags (
                                            product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    tag_id UUID NOT NULL REFERENCES catalog_tags(id) ON DELETE CASCADE,
    PRIMARY KEY (product_id, tag_id)
    );