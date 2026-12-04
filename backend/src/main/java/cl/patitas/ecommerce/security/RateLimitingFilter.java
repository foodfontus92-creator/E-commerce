package cl.patitas.ecommerce.security;

import cl.patitas.ecommerce.config.RateLimitProperties;
import cl.patitas.ecommerce.exception.ApiErrorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class RateLimitingFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000L;

    private record WindowCounter(long windowStartMs, int count) {}

    private final RateLimitProperties properties;
    private final ObjectMapper objectMapper;
    private final Map<String, WindowCounter> buckets = new ConcurrentHashMap<>();

    public RateLimitingFilter(RateLimitProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(
        @NonNull HttpServletRequest request,
        @NonNull HttpServletResponse response,
        @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        if (!properties.enabled() || !HttpMethod.POST.matches(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = request.getRequestURI();
        Integer limit = resolveLimitForPath(path);
        if (limit == null) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientKey = path + "|" + resolveClientIp(request);
        if (!tryConsume(clientKey, limit)) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader(HttpHeaders.RETRY_AFTER, "60");
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);

            ApiErrorResponse error = new ApiErrorResponse(
                OffsetDateTime.now(),
                HttpStatus.TOO_MANY_REQUESTS.value(),
                HttpStatus.TOO_MANY_REQUESTS.getReasonPhrase(),
                "Demasiadas solicitudes. Por seguridad, espera un minuto antes de reintentar.",
                path,
                null
            );
            objectMapper.writeValue(response.getWriter(), error);
            return;
        }

        filterChain.doFilter(request, response);
    }

    private Integer resolveLimitForPath(String path) {
        if ("/api/v1/auth/login".equals(path)) {
            return properties.loginMaxPerMinute();
        }
        if ("/api/v1/auth/register".equals(path)) {
            return properties.registerMaxPerMinute();
        }
        if ("/api/v1/orders".equals(path)) {
            return properties.ordersMaxPerMinute();
        }
        return null;
    }

    private boolean tryConsume(String key, int maxPerMinute) {
        long now = Instant.now().toEpochMilli();
        if (buckets.size() > 5000) {
            buckets.entrySet().removeIf(e -> now - e.getValue().windowStartMs() >= WINDOW_MS);
        }

        final boolean[] allowed = {false};
        buckets.compute(key, (k, existing) -> {
            if (existing == null || now - existing.windowStartMs() >= WINDOW_MS) {
                allowed[0] = true;
                return new WindowCounter(now, 1);
            }
            if (existing.count() < maxPerMinute) {
                allowed[0] = true;
                return new WindowCounter(existing.windowStartMs(), existing.count() + 1);
            }
            allowed[0] = false;
            return existing;
        });
        return allowed[0];
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    public void clearBuckets() {
        buckets.clear();
    }
}
