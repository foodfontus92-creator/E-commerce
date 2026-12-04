package cl.patitas.ecommerce.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.store")
public record StoreProperties(
    String name,
    String whatsapp,
    String pickupAddress,
    String bankName,
    String accountType,
    String accountNumber,
    String accountHolder,
    String accountRut,
    String accountEmail
) {
}
