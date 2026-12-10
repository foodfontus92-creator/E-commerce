package cl.patitas.ecommerce.dto;

import cl.patitas.ecommerce.domain.enums.CouponDiscountType;
import cl.patitas.ecommerce.domain.enums.DeliveryStatus;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.domain.enums.PaymentMethod;
import cl.patitas.ecommerce.domain.enums.PaymentStatus;
import cl.patitas.ecommerce.domain.enums.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class AdminDtos {
    private AdminDtos() {}

    public record UpdateOrderStatusRequest(
        @NotNull(message = "El estado de la orden es obligatorio.")
        OrderStatus orderStatus
    ) {}

    public record ReturnOrderRequest(
        @NotBlank(message = "Debes indicar el motivo de la devolución.")
        @Size(max = 500, message = "El motivo de la devolución no debe superar 500 caracteres.")
        String reason,
        boolean restock
    ) {}

    public record UpdateOrderDeliveryRequest(
        @NotNull(message = "El estado de despacho es obligatorio.")
        DeliveryStatus deliveryStatus,

        @Size(max = 100, message = "El nombre del repartidor no debe superar 100 caracteres.")
        String driverName,

        @Size(max = 30, message = "El teléfono del repartidor no debe superar 30 caracteres.")
        String driverPhone,

        @Size(max = 1000, message = "Las notas de despacho no deben superar 1000 caracteres.")
        String deliveryNotes
    ) {}

    public record DispatchStopDto(
        UUID orderId,
        String orderNumber,
        String customerName,
        String customerWhatsapp,
        String shippingAddress,
        String commune,
        OrderStatus orderStatus,
        PaymentMethod paymentMethod,
        PaymentStatus paymentStatus,
        Integer totalClp,
        Integer amountToCollectClp,
        List<String> itemsSummary
    ) {}

    public record DispatchDaySheetDto(
        LocalDate deliveryDate,
        String dayLabelEs,
        String timeWindow,
        int totalOrders,
        int totalAmountClp,
        int totalToCollectOnRouteClp,
        List<DispatchStopDto> stops
    ) {}

    public record DispatchRouteResponse(
        LocalDate fromDate,
        LocalDate toDate,
        int totalScheduledOrders,
        List<DispatchDaySheetDto> sheets
    ) {}

    public record StoreSettingsResponse(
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
        String deliveryDaysLabel,
        String deliveryDaysOfWeek,
        String bankTransferInfo,
        String returnPolicy
    ) {}

    public record UpdateStoreSettingsRequest(
        @Size(max = 120)
        String name,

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

    public record CategoryResponse(
        UUID id,
        String name,
        String slug,
        String description,
        String imageUrl,
        boolean active
    ) {}

    public record CategoryUpsertRequest(
        @NotBlank(message = "El nombre de la categoría es obligatorio.")
        @Size(max = 100)
        String name,

        @Size(max = 120)
        String slug,

        @Size(max = 500)
        String description,

        String imageUrl,

        boolean active
    ) {}

    public record CouponResponse(
        UUID id,
        String code,
        String description,
        CouponDiscountType discountType,
        Integer discountValue,
        Integer minOrderClp,
        Integer maxUses,
        Integer currentUses,
        OffsetDateTime validFrom,
        OffsetDateTime validUntil,
        boolean active
    ) {}

    public record CouponUpsertRequest(
        @NotBlank(message = "El código del cupón es obligatorio.")
        @Size(max = 40)
        String code,

        @Size(max = 200)
        String description,

        @NotNull(message = "El tipo de descuento es obligatorio.")
        CouponDiscountType discountType,

        @NotNull(message = "El valor del descuento es obligatorio.")
        @Min(value = 1, message = "El descuento debe ser mayor a 0.")
        Integer discountValue,

        @NotNull
        @Min(value = 0, message = "El mínimo de compra no puede ser negativo.")
        Integer minOrderClp,

        @Min(value = 1, message = "El límite de usos debe ser al menos 1.")
        Integer maxUses,

        OffsetDateTime validFrom,

        OffsetDateTime validUntil,

        boolean active
    ) {}

    public record ValidateCouponRequest(
        @NotBlank(message = "Ingresa un código promocional.")
        @Size(max = 40)
        String code,

        @NotNull
        @Min(0)
        Integer subtotalClp
    ) {}

    public record ValidateCouponResponse(
        boolean valid,
        String code,
        CouponDiscountType discountType,
        Integer discountValue,
        Integer discountClp,
        Integer minOrderClp,
        String message
    ) {}

    public record StoreUserResponse(
        UUID id,
        String fullName,
        String email,
        String phoneWhatsapp,
        Role role,
        boolean enabled,
        OffsetDateTime createdAt
    ) {}

    public record CreateStoreUserRequest(
        @NotBlank(message = "El nombre completo es obligatorio.")
        @Size(max = 150)
        String fullName,

        @NotBlank(message = "El correo es obligatorio.")
        @Email(message = "El correo no es válido.")
        String email,

        @NotBlank(message = "La contraseña es obligatoria.")
        @Pattern(
            regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).{10,100}$",
            message = "La contraseña debe tener al menos 10 caracteres, mayúscula, minúscula, número y símbolo."
        )
        String password,

        @NotBlank(message = "El WhatsApp es obligatorio.")
        @Pattern(regexp = "^\\+569\\d{8}$", message = "El WhatsApp debe tener formato +569XXXXXXXX.")
        String phoneWhatsapp,

        @NotNull(message = "El rol es obligatorio.")
        Role role
    ) {}

    public record UpdateStoreUserStatusRequest(
        @NotNull(message = "El estado es obligatorio.")
        Boolean enabled
    ) {}

    public record AuditLogResponse(
        Long id,
        Long tenantId,
        String actorEmail,
        String action,
        String targetEntity,
        String targetId,
        String details,
        String ipAddress,
        OffsetDateTime timestamp
    ) {}

    public record PaymentMethodMetricDto(
        String paymentMethod,
        long ordersCount,
        long totalClp
    ) {}

    public record TimeSeriesPointDto(
        String key,
        String label,
        long revenueClp,
        long ordersCount,
        long returnsClp
    ) {}

    public record OrderSummaryResponse(
        long totalOrders,
        Map<String, Long> countByStatus,
        long paidRevenueClp,
        long pendingPaymentCount,
        long inDeliveryCount,
        long deliveredCount,
        String period,
        LocalDate referenceDate,
        OffsetDateTime periodStart,
        OffsetDateTime periodEnd,
        long totalRevenue,
        long ordersCount,
        long averageTicket,
        long shippingRevenue,
        long discountsTotal,
        long returnsTotal,
        long returnsCount,
        List<PaymentMethodMetricDto> paymentMethodBreakdown,
        List<TimeSeriesPointDto> breakdown
    ) {}

    public record CreateCashClosureRequest(
        LocalDate closureDate,

        @Size(max = 1000, message = "Las observaciones no deben superar 1000 caracteres.")
        String notes
    ) {}

    public record CashClosureResponse(
        UUID id,
        LocalDate closureDate,
        OffsetDateTime periodStart,
        OffsetDateTime periodEnd,
        long totalSales,
        long totalReturns,
        long netTotal,
        int ordersCount,
        String breakdownJson,
        String notes,
        UUID closedByUserId,
        String closedByEmail,
        OffsetDateTime closedAt
    ) {}

    public record ToggleActiveRequest(
        @NotNull(message = "El estado active es obligatorio.")
        Boolean active
    ) {}

    public record ProductDeleteResponse(
        boolean deleted,
        boolean archived,
        String message
    ) {}

    public record StoreDriverResponse(
        UUID id,
        String name,
        String phone,
        String vehicleInfo,
        boolean active,
        OffsetDateTime createdAt
    ) {}

    public record CreateStoreDriverRequest(
        @NotBlank(message = "El nombre del repartidor es obligatorio.")
        @Size(max = 100, message = "El nombre del repartidor no debe superar 100 caracteres.")
        String name,

        @NotBlank(message = "El WhatsApp del repartidor es obligatorio.")
        @Size(max = 30, message = "El teléfono del repartidor no debe superar 30 caracteres.")
        @Pattern(
            regexp = "^\\+569\\d{8}$",
            message = "El WhatsApp del repartidor debe tener formato +569XXXXXXXX."
        )
        String phone,

        @Size(max = 150, message = "La información del vehículo no debe superar 150 caracteres.")
        String vehicleInfo
    ) {}



    public record CatalogTagUpsertRequest(
            @NotBlank(message = "El grupo de característica es obligatorio.")
            @Size(max = 80)
            String groupName,

            @NotBlank(message = "El nombre de la etiqueta es obligatorio.")
            @Size(max = 80)
            String name,

            boolean active
    ) {}

    public record ToggleFeaturedRequest(boolean featured) {}
}
