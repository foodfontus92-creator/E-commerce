package cl.patitas.ecommerce.security;

import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.exception.ApiErrorResponse;
import cl.patitas.ecommerce.repository.TenantRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.URI;
import java.time.OffsetDateTime;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Component
public class TenantResolverFilter extends OncePerRequestFilter {

    public static final String TENANT_HEADER = "X-Tenant-Slug";
    public static final String DEFAULT_TENANT_SLUG = "el-leon";
    public static final String LEGACY_DEFAULT_TENANT_SLUG = "patitas";
    private static final Set<String> DEFAULT_HOSTS = Set.of(
        "localhost",
        "127.0.0.1",
        "tienda.fodtech.cl",
        "api-tienda.fodtech.cl",
        "www.fodtech.cl",
        "fodtech.cl"
    );

    private final TenantRepository tenantRepository;
    private final ObjectMapper objectMapper;

    public TenantResolverFilter(TenantRepository tenantRepository, ObjectMapper objectMapper) {
        this.tenantRepository = tenantRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(
        @NonNull HttpServletRequest request,
        @NonNull HttpServletResponse response,
        @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        if (HttpMethod.OPTIONS.matches(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String uri = request.getRequestURI();
        if (uri != null && uri.startsWith("/api/v1/platform/")) {
            filterChain.doFilter(request, response);
            return;
        }

        try {
            Optional<Tenant> resolved = resolveTenant(request);
            if (resolved.isEmpty()) {
                writeErrorResponse(
                    response,
                    HttpStatus.NOT_FOUND,
                    "Tienda no encontrada para el dominio o identificador indicado.",
                    request.getRequestURI()
                );
                return;
            }

            Tenant tenant = resolved.get();
            if (!tenant.isActive()) {
                writeErrorResponse(
                    response,
                    HttpStatus.FORBIDDEN,
                    "Esta tienda se encuentra temporalmente suspendida.",
                    request.getRequestURI()
                );
                return;
            }

            TenantContext.setTenant(tenant.getId(), tenant.getSlug());
            filterChain.doFilter(request, response);
        } finally {
            TenantContext.clear();
        }
    }

    private Optional<Tenant> resolveTenant(HttpServletRequest request) {
        String headerSlug = request.getHeader(TENANT_HEADER);
        if (headerSlug != null && !headerSlug.isBlank()) {
            return tenantRepository.findBySlugIgnoreCase(headerSlug.trim().toLowerCase(Locale.ROOT));
        }

        String host = extractRequestHost(request);
        if (host != null && !host.isBlank()) {
            Optional<Tenant> byCustomDomain = tenantRepository.findByCustomDomainIgnoreCase(host);
            if (byCustomDomain.isPresent()) {
                return byCustomDomain;
            }
        }

        String slug = extractSlugFromHost(host);
        if (slug != null) {
            return tenantRepository.findBySlugIgnoreCase(slug);
        }
        return resolveDefaultTenant();
    }

    private Optional<Tenant> resolveDefaultTenant() {
        return tenantRepository.findBySlugIgnoreCase(DEFAULT_TENANT_SLUG)
            .or(() -> tenantRepository.findBySlugIgnoreCase(LEGACY_DEFAULT_TENANT_SLUG))
            .or(() -> tenantRepository.findAllByActiveTrue().stream().findFirst());
    }

    private String extractRequestHost(HttpServletRequest request) {
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank()) {
            try {
                String originHost = URI.create(origin.trim()).getHost();
                if (originHost != null && !originHost.isBlank()) {
                    return originHost.toLowerCase(Locale.ROOT);
                }
            } catch (IllegalArgumentException ignored) {
                // Fall back to forwarded/host headers
            }
        }

        String forwardedHost = request.getHeader("X-Forwarded-Host");
        if (forwardedHost != null && !forwardedHost.isBlank()) {
            return stripPort(forwardedHost.split(",")[0].trim().toLowerCase(Locale.ROOT));
        }

        String hostHeader = request.getHeader("Host");
        if (hostHeader != null && !hostHeader.isBlank()) {
            return stripPort(hostHeader.trim().toLowerCase(Locale.ROOT));
        }

        return request.getServerName() != null
            ? request.getServerName().toLowerCase(Locale.ROOT)
            : "localhost";
    }

    private String extractSlugFromHost(String host) {
        if (host == null || host.isBlank() || DEFAULT_HOSTS.contains(host)) {
            return null;
        }

        if (host.endsWith(".tienda.fodtech.cl")) {
            String sub = host.substring(0, host.length() - ".tienda.fodtech.cl".length());
            if (!sub.isBlank()) {
                return sub.split("\\.")[0];
            }
        }

        if (host.endsWith(".fodtech.cl")) {
            String sub = host.substring(0, host.length() - ".fodtech.cl".length());
            if (!sub.isBlank() && !Set.of("tienda", "api-tienda", "www").contains(sub)) {
                return sub.split("\\.")[0];
            }
        }

        return null;
    }

    private String stripPort(String host) {
        int colonIdx = host.indexOf(':');
        return colonIdx >= 0 ? host.substring(0, colonIdx) : host;
    }

    private void writeErrorResponse(
        HttpServletResponse response,
        HttpStatus status,
        String message,
        String path
    ) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ApiErrorResponse error = new ApiErrorResponse(
            OffsetDateTime.now(),
            status.value(),
            status.getReasonPhrase(),
            message,
            path,
            null
        );
        objectMapper.writeValue(response.getWriter(), error);
    }
}
