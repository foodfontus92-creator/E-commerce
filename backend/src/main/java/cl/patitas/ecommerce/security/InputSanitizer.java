package cl.patitas.ecommerce.security;

import cl.patitas.ecommerce.exception.BusinessValidationException;
import org.owasp.html.HtmlPolicyBuilder;
import org.owasp.html.PolicyFactory;
import org.springframework.stereotype.Component;

import java.util.Locale;

@Component
public class InputSanitizer {

    // Política estricta: elimina absolutamente cualquier etiqueta HTML/script/evento
    private static final PolicyFactory STRICT_PLAIN_TEXT_POLICY = new HtmlPolicyBuilder().toFactory();

    public String sanitizePlainText(String raw) {
        if (raw == null) {
            return null;
        }
        String sanitized = STRICT_PLAIN_TEXT_POLICY.sanitize(raw);
        // Decodificar entidades básicas generadas por el sanitizer en texto plano
        sanitized = sanitized
            .replace("&#39;", "'")
            .replace("&#34;", "\"")
            .replace("&#43;", "+")
            .replace("&amp;", "&")
            .trim();
        return sanitized;
    }

    public String sanitizeSafeUrlOrReference(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String sanitized = sanitizePlainText(raw);
        String lower = sanitized.toLowerCase(Locale.ROOT);
        if (lower.startsWith("javascript:") || lower.startsWith("vbscript:") || lower.startsWith("data:")) {
            throw new BusinessValidationException("El enlace o referencia ingresado contiene un esquema no permitido.");
        }
        return sanitized;
    }
}
