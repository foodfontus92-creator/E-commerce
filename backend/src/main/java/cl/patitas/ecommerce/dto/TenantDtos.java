package cl.patitas.ecommerce.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Map;

public final class TenantDtos {
    private TenantDtos() {}

    public record StorefrontConfigResponse(
        String slug,
        String name,
        String whatsappNumber,
        String primaryColor,
        String logoUrl,
        String tagline,
        String announcementBar,
        String heroTitle,
        String heroSubtitle,
        String heroImageUrl,
        boolean allowClientAdmin,
        boolean webpayEnabled,
        int shippingCostClp,
        int freeShippingThresholdClp,
        String deliveryTimeWindow,
        String pickupAddress,
        String deliveryDaysLabel,
        String deliveryDaysOfWeek,
        String bankTransferInfo,
        String returnPolicy
    ) {}

    public record PlatformDemoTenantResponse(
        String slug,
        String name,
        String tagline,
        String primaryColor,
        String logoUrl,
        String plan
    ) {}

    public record TenantSummaryResponse(
        Long id,
        String slug,
        String name,
        String customDomain,
        String whatsappNumber,
        String primaryColor,
        String logoUrl,
        String tagline,
        String announcementBar,
        String heroTitle,
        String heroSubtitle,
        String heroImageUrl,
        boolean active,
        boolean allowClientAdmin,
        String plan,
        String webpayEnv,
        boolean hasCustomWebpayCredentials,
        BigDecimal monthlyFeeClp,
        String billingStatus,
        LocalDate nextBillingDate,
        Integer graceDays,
        long productCount,
        long orderCount,
        String deliveryDaysLabel,
        String deliveryDaysOfWeek,
        String bankTransferInfo,
        String returnPolicy,
        OffsetDateTime createdAt
    ) {}

    public record PlatformMetricsResponse(
        long totalTenants,
        long activeTenants,
        long suspendedTenants,
        long totalGlobalOrders,
        BigDecimal totalGrossRevenue,
        BigDecimal monthlyRecurringRevenueClp,
        long overdueTenantsCount,
        long upcomingRenewalsCount,
        Map<String, Long> tenantsByPlan
    ) {}

    public record CreateTenantRequest(
        @NotBlank(message = "El slug de la tienda es obligatorio.")
        @Pattern(regexp = "^[a-z0-9-]{2,60}$", message = "El slug debe usar solo minúsculas, números y guiones (2 a 60 caracteres).")
        String slug,

        @NotBlank(message = "El nombre de la tienda es obligatorio.")
        @Size(max = 120)
        String name,

        @Size(max = 180)
        String customDomain,

        @Size(max = 30)
        String whatsappNumber,

        @Pattern(regexp = "^#[0-9a-fA-F]{6}$", message = "El color primario debe ser hexadecimal (#RRGGBB).")
        String primaryColor,

        String logoUrl,

        @Size(max = 120)
        String tagline,

        @Size(max = 200)
        String announcementBar,

        @Size(max = 180)
        String heroTitle,

        String heroSubtitle,

        String heroImageUrl,

        @Size(max = 30)
        String plan,

        @DecimalMin(value = "0.00", message = "La tarifa mensual no puede ser negativa.")
        BigDecimal monthlyFeeClp,

        @Min(value = 0, message = "Los días de gracia no pueden ser negativos.")
        @Max(value = 60, message = "Los días de gracia no pueden superar 60 días.")
        Integer graceDays,

        Boolean allowClientAdmin,

        @Size(max = 50)
        String webpayCommerceCode,

        @Size(max = 120)
        String webpayApiKey,

        @Pattern(regexp = "^(TEST|LIVE)$", message = "webpayEnv debe ser TEST o LIVE.")
        String webpayEnv,

        @NotBlank(message = "El nombre del administrador inicial es obligatorio.")
        @Size(max = 150)
        String adminFullName,

        @NotBlank(message = "El correo del administrador inicial es obligatorio.")
        @Email(message = "Formato de correo inválido.")
        String adminEmail,

        @NotBlank(message = "La contraseña del administrador inicial es obligatoria.")
        @Pattern(
            regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).{10,100}$",
            message = "La contraseña debe tener al menos 10 caracteres, incluir mayúscula, minúscula, número y símbolo."
        )
        String adminPassword,

        @NotBlank(message = "El WhatsApp del administrador es obligatorio.")
        @Pattern(regexp = "^\\+569\\d{8}$", message = "El WhatsApp debe tener formato chileno +569XXXXXXXX.")
        String adminPhoneWhatsapp
    ) {}

    public record UpdateTenantRequest(
        @Size(max = 120)
        String name,

        @Size(max = 180)
        String customDomain,

        @Size(max = 30)
        String whatsappNumber,

        @Pattern(regexp = "^#[0-9a-fA-F]{6}$", message = "El color primario debe ser hexadecimal (#RRGGBB).")
        String primaryColor,

        String logoUrl,

        @Size(max = 120)
        String tagline,

        @Size(max = 200)
        String announcementBar,

        @Size(max = 180)
        String heroTitle,

        String heroSubtitle,

        String heroImageUrl,

        @Size(max = 30)
        String plan,

        @DecimalMin(value = "0.00", message = "La tarifa mensual no puede ser negativa.")
        BigDecimal monthlyFeeClp,

        @Pattern(regexp = "^(PAID|PENDING|OVERDUE)$", message = "billingStatus debe ser PAID, PENDING o OVERDUE.")
        String billingStatus,

        LocalDate nextBillingDate,

        @Min(value = 0, message = "Los días de gracia no pueden ser negativos.")
        @Max(value = 60, message = "Los días de gracia no pueden superar 60 días.")
        Integer graceDays,

        Boolean allowClientAdmin,

        Boolean active,

        @Size(max = 50)
        String webpayCommerceCode,

        @Size(max = 120)
        String webpayApiKey,

        @Pattern(regexp = "^(TEST|LIVE)$", message = "webpayEnv debe ser TEST o LIVE.")
        String webpayEnv,

        @Size(max = 120)
        String deliveryDaysLabel,

        @Size(max = 30)
        @Pattern(
            regexp = "^([1-7](,[1-7])*)?$",
            message = "Los días de despacho deben indicarse como números del 1 al 7 separados por coma (ej. 1,3,5)."
        )
        String deliveryDaysOfWeek,

        @Size(max = 2000)
        String bankTransferInfo,

        @Size(max = 2000)
        String returnPolicy
    ) {}

    public record UpdateTenantStatusRequest(
        @NotNull(message = "El estado active es obligatorio.")
        Boolean active
    ) {}

    public record ResetAdminPasswordRequest(
        @NotBlank(message = "La nueva contraseña es obligatoria.")
        @Pattern(
            regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).{10,100}$",
            message = "La contraseña debe tener mínimo 10 caracteres (mayúscula, minúscula, número y símbolo)."
        )
        String newPassword
    ) {}

    public record AdminPasswordResetResponse(
        Long tenantId,
        String adminEmail,
        String message
    ) {}

    public record RecordTenantPaymentRequest(
        @NotNull(message = "El monto del pago es obligatorio.")
        @DecimalMin(value = "1.00", message = "El monto debe ser mayor a cero.")
        BigDecimal amountClp,

        @NotBlank(message = "El método de pago es obligatorio.")
        @Size(max = 40)
        String paymentMethod,

        @Size(max = 100)
        String referenceCode,

        @NotNull(message = "La cantidad de meses pagados es obligatoria.")
        @Min(value = 1, message = "Debe registrar al menos 1 mes.")
        @Max(value = 36, message = "Máximo 36 meses por registro.")
        Integer monthsPaid,

        String notes
    ) {}

    public record TenantPaymentResponse(
        Long id,
        Long tenantId,
        BigDecimal amountClp,
        String paymentMethod,
        String referenceCode,
        LocalDate periodStart,
        LocalDate periodEnd,
        String notes,
        OffsetDateTime recordedAt
    ) {}
}
