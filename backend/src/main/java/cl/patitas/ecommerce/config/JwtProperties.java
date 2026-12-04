package cl.patitas.ecommerce.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(
    String secret,
    String issuer,
    String audience,
    long accessExpirationMs,
    long refreshExpirationMs
) {
}
