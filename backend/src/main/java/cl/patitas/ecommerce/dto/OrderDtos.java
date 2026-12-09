package cl.patitas.ecommerce.dto;

import cl.patitas.ecommerce.domain.enums.DeliveryStatus;
import cl.patitas.ecommerce.domain.enums.DeliveryType;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.domain.enums.PaymentMethod;
import cl.patitas.ecommerce.domain.enums.PaymentStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class OrderDtos {
    private OrderDtos() {}

    public record OrderItemRequest(
        @NotNull(message = "El variantId es obligatorio.")
        UUID variantId,

        @NotNull(message = "La cantidad es obligatoria.")
        @Min(value = 1, message = "La cantidad mínima es 1.")
        @Max(value = 50, message = "La cantidad máxima por ítem es 50.")
        Integer quantity,

        boolean isSubscription
    ) {}

    public record CreateOrderRequest(
        @NotBlank(message = "El nombre del cliente es obligatorio.")
        @Size(max = 150)
        String customerName,

        @NotBlank(message = "El correo del cliente es obligatorio.")
        @Email(message = "El formato de correo electrónico no es válido.")
        String customerEmail,

        @NotBlank(message = "El WhatsApp es obligatorio.")
        @Pattern(regexp = "^\\+569\\d{8}$", message = "El WhatsApp debe tener formato chileno +569XXXXXXXX.")
        String customerWhatsapp,

        @NotNull(message = "El tipo de entrega es obligatorio.")
        DeliveryType deliveryType,

        @Size(max = 255)
        String shippingAddress,

        @Size(max = 100)
        String commune,

        @NotNull(message = "La fecha programada de entrega es obligatoria.")
        LocalDate scheduledDeliveryDate,

        @NotNull(message = "El método de pago es obligatorio.")
        PaymentMethod paymentMethod,

        @Size(max = 40)
        String walletProvider,

        @Size(max = 500)
        String transferReceiptUrl,

        @Size(max = 40)
        String couponCode,

        @NotEmpty(message = "El carrito no puede estar vacío.")
        @Valid
        List<OrderItemRequest> items
    ) {}

    public record OrderItemResponse(
        UUID id,
        UUID variantId,
        String productName,
        String brand,
        BigDecimal weightKg,
        String sku,
        Integer quantity,
        Integer unitPriceClp,
        Integer lineTotalClp,
        boolean isSubscription
    ) {}

    public record PaymentSummaryResponse(
        UUID id,
        PaymentMethod paymentMethod,
        PaymentStatus status,
        Integer amountClp,
        String webpayToken,
        String authorizationCode,
        String paymentTypeCode,
        Integer installmentsNumber,
        String cardNumber,
        String transferReceiptUrl,
        String walletProvider,
        OffsetDateTime transactionDate
    ) {}

    public record OrderResponse(
        UUID id,
        String orderNumber,
        String customerName,
        String customerEmail,
        String customerWhatsapp,
        String shippingAddress,
        String commune,
        DeliveryType deliveryType,
        LocalDate scheduledDeliveryDate,
        String deliveryTimeWindow,
        Integer subtotalClp,
        Integer shippingCostClp,
        String couponCode,
        Integer discountClp,
        Integer totalClp,
        OrderStatus orderStatus,
        DeliveryStatus deliveryStatus,
        String driverName,
        String driverPhone,
        String deliveryNotes,
        String deliveryToken,
        UUID trackingToken,
        OffsetDateTime deliveredAt,
        String deliveryConfirmedBy,
        String returnReason,
        OffsetDateTime returnedAt,
        boolean restockedOnReturn,
        OffsetDateTime createdAt,
        List<OrderItemResponse> items,
        PaymentSummaryResponse payment
    ) {}

    public record PublicOrderTrackingResponse(
        String orderNumber,
        OrderStatus orderStatus,
        DeliveryStatus deliveryStatus,
        DeliveryType deliveryType,
        LocalDate scheduledDeliveryDate,
        String deliveryTimeWindow,
        String commune,
        String driverName,
        String driverPhone,
        String deliveryNotes,
        Integer totalClp,
        OffsetDateTime createdAt,
        List<OrderItemResponse> items
    ) {}

    public record ValidateCartRequest(
        DeliveryType deliveryType,

        @Size(max = 40)
        String couponCode,

        @NotEmpty(message = "El carrito no puede estar vacío.")
        @Valid
        List<OrderItemRequest> items
    ) {}

    public record ValidatedCartLineResponse(
        UUID variantId,
        String productName,
        String brand,
        BigDecimal weightKg,
        Integer requestedQuantity,
        Integer availableStock,
        Integer unitPriceClp,
        Integer lineSubtotalClp,
        boolean available,
        String message
    ) {}

    public record CartValidationResponse(
        boolean valid,
        Integer subtotalClp,
        Integer discountClp,
        Integer shippingCostClp,
        Integer totalClp,
        Boolean couponValid,
        String couponMessage,
        List<ValidatedCartLineResponse> items
    ) {}

    public record DriverDeliveryInfoResponse(
        String orderNumber,
        String storeName,
        String customerName,
        String customerWhatsapp,
        String shippingAddress,
        String commune,
        DeliveryType deliveryType,
        LocalDate scheduledDeliveryDate,
        String deliveryTimeWindow,
        OrderStatus orderStatus,
        DeliveryStatus deliveryStatus,
        PaymentMethod paymentMethod,
        PaymentStatus paymentStatus,
        Integer totalClp,
        Integer amountToCollectClp,
        String driverName,
        String deliveryNotes,
        OffsetDateTime deliveredAt,
        String deliveryConfirmedBy,
        List<OrderItemResponse> items
    ) {}

    public record ConfirmDriverDeliveryRequest(
        @Size(max = 120)
        String confirmedBy,

        @Size(max = 500)
        String notes
    ) {}
}
