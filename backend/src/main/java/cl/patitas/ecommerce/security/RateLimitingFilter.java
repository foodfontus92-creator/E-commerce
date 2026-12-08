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
    public static final int MAX_CONSECUTIVE_FAILURES = 10;
    public static final long LOCKOUT_DURATION_MS = 15 * 60_000L;

    private record WindowCounter(long windowStartMs, int count) {}
    private record FailureState(int consecutiveFailures, long lockedUntilMs) {}

    private final RateLimitProperties properties;
    private final ObjectMapper objectMapper;
    private final Map<String, WindowCounter> buckets = new ConcurrentHashMap<>();
    private final Map<String, FailureState> failureStates = new ConcurrentHashMap<>();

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
        if (!properties.enabled()) {
            filterChain.doFilter(request, response);
            return;
        }

        String method = request.getMethod();
        String path = request.getRequestURI();
        Integer limit = resolveLimitForRequest(method, path);
        if (limit == null) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = resolveClientIp(request);

        if ("/api/v1/auth/login".equals(path) || "/api/v1/auth/password".equals(path)) {
            long lockRemainingSec = remainingLockSeconds(clientIp);
            if (lockRemainingSec > 0) {
                writeTooManyRequests(
                    response,
                    path,
                    lockRemainingSec,
                    "Cuenta/IP bloqueada temporalmente por 15 minutos tras múltiples intentos fallidos."
                );
                return;
            }
        }

        String clientKey = method + ":" + path + "|" + clientIp;
        if (!tryConsume(clientKey, limit)) {
            writeTooManyRequests(
                response,
                path,
                60L,
                "Demasiadas solicitudes. Por seguridad, espera un minuto antes de reintentar."
            );
            return;
        }

        filterChain.doFilter(request, response);
    }

    private Integer resolveLimitForRequest(String method, String path) {
        if (HttpMethod.POST.matches(method)) {
            if ("/api/v1/auth/login".equals(path)) {
                return properties.loginMaxPerMinute();
            }
            if ("/api/v1/auth/register".equals(path)) {
                return properties.registerMaxPerMinute();
            }
            if ("/api/v1/orders".equals(path)) {
                return properties.ordersMaxPerMinute();
            }
        }
        if (HttpMethod.PATCH.matches(method) && "/api/v1/auth/password".equals(path)) {
            return properties.passwordMaxPerMinute();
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

    public boolean recordAuthFailure(String clientIp) {
        if (clientIp == null || clientIp.isBlank()) {
            return false;
        }
        long now = Instant.now().toEpochMilli();
        final boolean[] triggeredLock = {false};
        failureStates.compute(clientIp, (ip, existing) -> {
            if (existing == null || (existing.lockedUntilMs() > 0 && now >= existing.lockedUntilMs())) {
                return new FailureState(1, 0L);
            }
            int nextCount = existing.consecutiveFailures() + 1;
            if (nextCount >= MAX_CONSECUTIVE_FAILURES) {
                triggeredLock[0] = true;
                return new FailureState(nextCount, now + LOCKOUT_DURATION_MS);
            }
            return new FailureState(nextCount, 0L);
        });
        return triggeredLock[0];
    }

    public void resetAuthFailures(String clientIp) {
        if (clientIp != null && !clientIp.isBlank()) {
            failureStates.remove(clientIp);
        }
    }

    public long remainingLockSeconds(String clientIp) {
        if (clientIp == null || clientIp.isBlank()) {
            return 0L;
        }
        FailureState state = failureStates.get(clientIp);
        if (state == null || state.lockedUntilMs() <= 0) {
            return 0L;
        }
        long diffMs = state.lockedUntilMs() - Instant.now().toEpochMilli();
        if (diffMs <= 0) {
            failureStates.remove(clientIp);
            return 0L;
        }
        return (diffMs + 999L) / 1000L;
    }

    public String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    public void clearBuckets() {
        buckets.clear();
        failureStates.clear();
    }

    public void clearMinuteWindowsOnly() {
        buckets.clear();
    }

    private void writeTooManyRequests(
        HttpServletResponse response,
        String path,
        long retryAfterSeconds,
        String message
    ) throws IOException {
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);

        ApiErrorResponse error = new ApiErrorResponse(
            OffsetDateTime.now(),
            HttpStatus.TOO_MANY_REQUESTS.value(),
            HttpStatus.TOO_MANY_REQUESTS.getReasonPhrase(),
            message,
            path,
            null
        );
        objectMapper.writeValue(response.getWriter(), error);
    }
}
