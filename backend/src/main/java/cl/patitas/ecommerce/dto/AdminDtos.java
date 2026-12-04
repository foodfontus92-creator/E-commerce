package cl.patitas.ecommerce.dto;

import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.domain.enums.PaymentMethod;
import cl.patitas.ecommerce.domain.enums.PaymentStatus;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class AdminDtos {
    private AdminDtos() {}

    public record UpdateOrderStatusRequest(
        @NotNull(message = "El estado de la orden es obligatorio.")
        OrderStatus orderStatus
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
}
