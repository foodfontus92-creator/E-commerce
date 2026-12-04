package cl.patitas.ecommerce.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Map;

public final class TenantDtos {
    private TenantDtos() {}

    public record StorefrontConfigResponse(
        String slug,
        String name,
        String whatsappNumber,
        String primaryColor,
        String logoUrl
    ) {}

    public record TenantSummaryResponse(
        Long id,
        String slug,
        String name,
        String customDomain,
        String whatsappNumber,
        String primaryColor,
        String logoUrl,
        boolean active,
        String plan,
        String webpayEnv,
        boolean hasCustomWebpayCredentials,
        long productCount,
        long orderCount,
        OffsetDateTime createdAt
    ) {}

    public record PlatformMetricsResponse(
        long totalTenants,
        long activeTenants,
        long suspendedTenants,
        long totalGlobalOrders,
        BigDecimal totalGrossRevenue,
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

        @Size(max = 30)
        String plan,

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

        @Size(max = 30)
        String plan,

        Boolean active,

        @Size(max = 50)
        String webpayCommerceCode,

        @Size(max = 120)
        String webpayApiKey,

        @Pattern(regexp = "^(TEST|LIVE)$", message = "webpayEnv debe ser TEST o LIVE.")
        String webpayEnv
    ) {}

    public record UpdateTenantStatusRequest(
        @NotNull(message = "El estado active es obligatorio.")
        Boolean active
    ) {}

    public record ResetAdminPasswordRequest(
        @NotBlank(message = "La nueva contraseña es obligatoria.")
        @Size(min = 8, max = 100, message = "La nueva contraseña debe tener al menos 8 caracteres.")
        String newPassword
    ) {}

    public record AdminPasswordResetResponse(
        Long tenantId,
        String adminEmail,
        String message
    ) {}
}
