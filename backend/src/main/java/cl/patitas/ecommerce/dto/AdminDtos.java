package cl.patitas.ecommerce.dto;

import cl.patitas.ecommerce.domain.enums.DeliveryStatus;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.domain.enums.PaymentMethod;
import cl.patitas.ecommerce.domain.enums.PaymentStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class AdminDtos {
    private AdminDtos() {}

    public record UpdateOrderStatusRequest(
        @NotNull(message = "El estado de la orden es obligatorio.")
        OrderStatus orderStatus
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
        String heroImageUrl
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

        String heroImageUrl
    ) {}
}
