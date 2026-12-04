package cl.patitas.ecommerce.domain.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.OffsetDateTime;
import java.util.Objects;

@Entity
@Table(
    name = "tenants",
    indexes = {
        @Index(name = "idx_tenants_slug", columnList = "slug"),
        @Index(name = "idx_tenants_custom_domain", columnList = "custom_domain")
    }
)
public class Tenant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "slug", nullable = false, unique = true, length = 60)
    private String slug;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "custom_domain", unique = true, length = 180)
    private String customDomain;

    @Column(name = "whatsapp_number", length = 30)
    private String whatsappNumber;

    @Column(name = "primary_color", length = 20)
    private String primaryColor = "#10b981";

    @Column(name = "logo_url", columnDefinition = "TEXT")
    private String logoUrl;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "plan", nullable = false, length = 30)
    private String plan = "PRO";

    @Column(name = "webpay_commerce_code", length = 50)
    private String webpayCommerceCode;

    @Column(name = "webpay_api_key", length = 120)
    private String webpayApiKey;

    @Column(name = "webpay_env", length = 20)
    private String webpayEnv = "TEST";

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getCustomDomain() { return customDomain; }
    public void setCustomDomain(String customDomain) { this.customDomain = customDomain; }

    public String getWhatsappNumber() { return whatsappNumber; }
    public void setWhatsappNumber(String whatsappNumber) { this.whatsappNumber = whatsappNumber; }

    public String getPrimaryColor() { return primaryColor; }
    public void setPrimaryColor(String primaryColor) { this.primaryColor = primaryColor; }

    public String getLogoUrl() { return logoUrl; }
    public void setLogoUrl(String logoUrl) { this.logoUrl = logoUrl; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }

    public String getPlan() { return plan; }
    public void setPlan(String plan) { this.plan = plan; }

    public String getWebpayCommerceCode() { return webpayCommerceCode; }
    public void setWebpayCommerceCode(String webpayCommerceCode) { this.webpayCommerceCode = webpayCommerceCode; }

    public String getWebpayApiKey() { return webpayApiKey; }
    public void setWebpayApiKey(String webpayApiKey) { this.webpayApiKey = webpayApiKey; }

    public String getWebpayEnv() { return webpayEnv; }
    public void setWebpayEnv(String webpayEnv) { this.webpayEnv = webpayEnv; }

    public OffsetDateTime getCreatedAt() { return createdAt; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Tenant other)) return false;
        return id != null && Objects.equals(id, other.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
