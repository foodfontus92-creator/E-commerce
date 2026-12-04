package cl.patitas.ecommerce.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.delivery")
public record DeliveryProperties(
    int maxDailySlots,
    int freeShippingThresholdClp,
    int shippingCostClp,
    String timeWindow
) {
}
