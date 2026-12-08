package cl.patitas.ecommerce.security;

import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.exception.ApiErrorResponse;
import cl.patitas.ecommerce.service.AuditLogService;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.OffsetDateTime;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final AuthCookieService authCookieService;
    private final CustomUserDetailsService userDetailsService;
    private final AuditLogService auditLogService;
    private final ObjectMapper objectMapper;

    public JwtAuthenticationFilter(
        JwtService jwtService,
        AuthCookieService authCookieService,
        CustomUserDetailsService userDetailsService,
        AuditLogService auditLogService,
        ObjectMapper objectMapper
    ) {
        this.jwtService = jwtService;
        this.authCookieService = authCookieService;
        this.userDetailsService = userDetailsService;
        this.auditLogService = auditLogService;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(
        @NonNull HttpServletRequest request,
        @NonNull HttpServletResponse response,
        @NonNull FilterChain filterChain
    ) throws ServletException, IOException {
        String jwt = authCookieService.extractCookieValue(request, AuthCookieService.ACCESS_COOKIE_NAME);
        if ((jwt == null || jwt.isBlank())) {
            String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
            if (authHeader != null && authHeader.startsWith("Bearer ")) {
                jwt = authHeader.substring(7).trim();
            }
        }
        if (jwt == null || jwt.isBlank()) {
            filterChain.doFilter(request, response);
            return;
        }

        try {
            Claims claims = jwtService.parseAndValidate(jwt, JwtService.TOKEN_TYPE_ACCESS);
            String userEmail = claims.getSubject();
            String role = claims.get("role", String.class);
            Number tenantIdNum = claims.get("tenantId", Number.class);
            Long tokenTenantId = tenantIdNum != null ? tenantIdNum.longValue() : null;
            Long activeTenantId = TenantContext.requireTenantId();

            boolean isSuperAdmin = Role.ROLE_SUPER_ADMIN.name().equals(role);
            if (!isSuperAdmin && (tokenTenantId == null || !tokenTenantId.equals(activeTenantId))) {
                SecurityContextHolder.clearContext();
                auditLogService.record(
                    activeTenantId,
                    userEmail,
                    "CROSS_TENANT_BLOCKED",
                    "TENANT",
                    String.valueOf(tokenTenantId),
                    "Intento de acceso cross-tenant bloqueado hacia tenantId=" + activeTenantId,
                    resolveIp(request)
                );
                writeForbidden(response, request.getRequestURI());
                return;
            }

            if (userEmail != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                UserDetails userDetails = userDetailsService.loadUserByUsername(userEmail);
                if (userDetails instanceof SecurityUser securityUser
                    && userEmail.equalsIgnoreCase(securityUser.getUsername())
                    && securityUser.isEnabled()
                    && !jwtService.isIssuedBeforePasswordChange(claims, securityUser.getPasswordChangedAt())
                    && (securityUser.getRole() == Role.ROLE_SUPER_ADMIN || securityUser.getTenantId().equals(activeTenantId))) {
                    UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(
                        securityUser,
                        null,
                        securityUser.getAuthorities()
                    );
                    authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authToken);
                } else {
                    SecurityContextHolder.clearContext();
                }
            }
        } catch (Exception ignored) {
            SecurityContextHolder.clearContext();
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

    private void writeForbidden(HttpServletResponse response, String path) throws IOException {
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        ApiErrorResponse error = new ApiErrorResponse(
            OffsetDateTime.now(),
            HttpStatus.FORBIDDEN.value(),
            HttpStatus.FORBIDDEN.getReasonPhrase(),
            "Tu sesión pertenece a otra tienda. Inicia sesión en esta tienda.",
            path,
            null
        );
        objectMapper.writeValue(response.getWriter(), error);
    }
}
