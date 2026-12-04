package cl.patitas.ecommerce.config;

import cl.transbank.common.IntegrationType;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.webpay")
public record WebpayProperties(
    String env,
    String commerceCode,
    String apiKey,
    String returnUrl
) {
    public IntegrationType integrationType() {
        return "LIVE".equalsIgnoreCase(env) ? IntegrationType.LIVE : IntegrationType.TEST;
    }
}
