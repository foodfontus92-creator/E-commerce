package cl.patitas.ecommerce.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.rate-limit")
public record RateLimitProperties(
    boolean enabled,
    int loginMaxPerMinute,
    int registerMaxPerMinute,
    int passwordMaxPerMinute,
    int ordersMaxPerMinute
) {
    public RateLimitProperties {
        if (passwordMaxPerMinute <= 0) {
            passwordMaxPerMinute = 5;
        }
    }
}
