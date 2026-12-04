package cl.patitas.ecommerce.dto;

import cl.patitas.ecommerce.domain.enums.DeliveryDay;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public final class SubscriptionDtos {
    private SubscriptionDtos() {}

    public record SubscriptionResponse(
        UUID id,
        UUID variantId,
        String productName,
        String brand,
        String imageUrl,
        BigDecimal weightKg,
        Integer regularPriceClp,
        Integer subscriptionPriceClp,
        Integer discountPercent,
        Integer frequencyDays,
        DeliveryDay preferredDeliveryDay,
        LocalDate nextBillingDate,
        boolean active
    ) {}

    public record UpdateSubscriptionRequest(
        @Min(7)
        @Max(90)
        Integer frequencyDays,
        DeliveryDay preferredDeliveryDay,
        Boolean active
    ) {}
}
