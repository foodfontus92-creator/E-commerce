package cl.patitas.ecommerce.security;

import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.exception.ApiErrorResponse;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.repository.UserRepository;
import cl.patitas.ecommerce.service.AuditLogService;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.OffsetDateTime;

@Component
public class TenantSecurityFilter extends OncePerRequestFilter {

    private final TenantRepository tenantRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;
    private final ObjectMapper objectMapper;

    public TenantSecurityFilter(
        TenantRepository tenantRepository,
        UserRepository userRepository,
        AuditLogService auditLogService,
        ObjectMapper objectMapper
    ) {
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
        this.auditLogService = auditLogService;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(
        @NonNull HttpServletRequest request,
        @NonNull HttpServletResponse response,
        @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated()
            && authentication.getPrincipal() instanceof SecurityUser securityUser) {

            if (securityUser.getRole() != Role.ROLE_SUPER_ADMIN) {
                Long activeTenantId = TenantContext.getTenantId();
                if (activeTenantId == null || !activeTenantId.equals(securityUser.getTenantId())) {
                    SecurityContextHolder.clearContext();
                    auditLogService.record(
                        activeTenantId,
                        securityUser.getUsername(),
                        "CROSS_TENANT_BLOCKED",
                        "TENANT",
                        String.valueOf(securityUser.getTenantId()),
                        "TenantSecurityFilter bloqueó sesión perteneciente a otro tenant.",
                        resolveIp(request)
                    );
                    writeError(
                        response,
                        HttpStatus.FORBIDDEN,
                        "Acceso denegado: tu cuenta no pertenece a esta tienda.",
                        request.getRequestURI()
                    );
                    return;
                }

                Tenant activeTenant = tenantRepository.findById(activeTenantId).orElse(null);
                if (activeTenant == null || !activeTenant.isActive()) {
                    SecurityContextHolder.clearContext();
                    writeError(
                        response,
                        HttpStatus.FORBIDDEN,
                        "La tienda se encuentra suspendida o inactiva.",
                        request.getRequestURI()
                    );
                    return;
                }

                User dbUser = userRepository.findByIdAndTenantId(securityUser.getId(), activeTenantId).orElse(null);
                if (dbUser == null || !dbUser.isEnabled()) {
                    SecurityContextHolder.clearContext();
                    writeError(
                        response,
                        HttpStatus.UNAUTHORIZED,
                        "Tu cuenta ha sido deshabilitada.",
                        request.getRequestURI()
                    );
                    return;
                }
            } else {
                boolean enabled = userRepository.findById(securityUser.getId())
                    .map(User::isEnabled)
                    .orElse(false);
                if (!enabled) {
                    SecurityContextHolder.clearContext();
                    writeError(
                        response,
                        HttpStatus.UNAUTHORIZED,
                        "Tu cuenta de plataforma ha sido deshabilitada.",
                        request.getRequestURI()
                    );
                    return;
                }
            }
        }

        filterChain.doFilter(request, response);
    }

    private String resolveIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    private void writeError(HttpServletResponse response, HttpStatus status, String message, String path)
        throws IOException {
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
