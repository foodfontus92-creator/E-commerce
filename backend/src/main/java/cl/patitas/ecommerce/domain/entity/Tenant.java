package cl.patitas.ecommerce.domain.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDate;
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

    @Column(name = "tagline", length = 120)
    private String tagline;

    @Column(name = "hero_title", length = 180)
    private String heroTitle;

    @Column(name = "hero_subtitle", columnDefinition = "TEXT")
    private String heroSubtitle;

    @Column(name = "hero_image_url", columnDefinition = "TEXT")
    private String heroImageUrl;

    @Column(name = "announcement_bar", length = 200)
    private String announcementBar;

    @Column(name = "monthly_fee_clp", nullable = false, precision = 12, scale = 2)
    private BigDecimal monthlyFeeClp = new BigDecimal("29990.00");

    @Column(name = "billing_status", nullable = false, length = 20)
    private String billingStatus = "PAID";

    @Column(name = "next_billing_date", nullable = false)
    private LocalDate nextBillingDate = LocalDate.now().plusDays(30);

    @Column(name = "grace_days", nullable = false)
    private Integer graceDays = 3;

    @Column(name = "allow_client_admin", nullable = false)
    private boolean allowClientAdmin = true;

    @Column(name = "delivery_days_label", length = 120)
    private String deliveryDaysLabel;

    @Column(name = "delivery_days_of_week", length = 30)
    private String deliveryDaysOfWeek;

    @Column(name = "bank_transfer_info", columnDefinition = "TEXT")
    private String bankTransferInfo;

    @Column(name = "return_policy", columnDefinition = "TEXT")
    private String returnPolicy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @PrePersist
    void ensureBillingDefaults() {
        if (monthlyFeeClp == null) {
            monthlyFeeClp = new BigDecimal("29990.00");
        }
        if (billingStatus == null || billingStatus.isBlank()) {
            billingStatus = "PAID";
        }
        if (nextBillingDate == null) {
            nextBillingDate = LocalDate.now().plusDays(30);
        }
        if (graceDays == null) {
            graceDays = 3;
        }
    }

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

    public String getTagline() { return tagline; }
    public void setTagline(String tagline) { this.tagline = tagline; }

    public String getHeroTitle() { return heroTitle; }
    public void setHeroTitle(String heroTitle) { this.heroTitle = heroTitle; }

    public String getHeroSubtitle() { return heroSubtitle; }
    public void setHeroSubtitle(String heroSubtitle) { this.heroSubtitle = heroSubtitle; }

    public String getHeroImageUrl() { return heroImageUrl; }
    public void setHeroImageUrl(String heroImageUrl) { this.heroImageUrl = heroImageUrl; }

    public String getAnnouncementBar() { return announcementBar; }
    public void setAnnouncementBar(String announcementBar) { this.announcementBar = announcementBar; }

    public BigDecimal getMonthlyFeeClp() { return monthlyFeeClp; }
    public void setMonthlyFeeClp(BigDecimal monthlyFeeClp) { this.monthlyFeeClp = monthlyFeeClp; }

    public String getBillingStatus() { return billingStatus; }
    public void setBillingStatus(String billingStatus) { this.billingStatus = billingStatus; }

    public LocalDate getNextBillingDate() { return nextBillingDate; }
    public void setNextBillingDate(LocalDate nextBillingDate) { this.nextBillingDate = nextBillingDate; }

    public Integer getGraceDays() { return graceDays; }
    public void setGraceDays(Integer graceDays) { this.graceDays = graceDays; }

    public boolean isAllowClientAdmin() { return allowClientAdmin; }
    public void setAllowClientAdmin(boolean allowClientAdmin) { this.allowClientAdmin = allowClientAdmin; }

    public String getDeliveryDaysLabel() { return deliveryDaysLabel; }
    public void setDeliveryDaysLabel(String deliveryDaysLabel) { this.deliveryDaysLabel = deliveryDaysLabel; }

    public String getDeliveryDaysOfWeek() { return deliveryDaysOfWeek; }
    public void setDeliveryDaysOfWeek(String deliveryDaysOfWeek) { this.deliveryDaysOfWeek = deliveryDaysOfWeek; }

    public String getBankTransferInfo() { return bankTransferInfo; }
    public void setBankTransferInfo(String bankTransferInfo) { this.bankTransferInfo = bankTransferInfo; }

    public String getReturnPolicy() { return returnPolicy; }
    public void setReturnPolicy(String returnPolicy) { this.returnPolicy = returnPolicy; }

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
