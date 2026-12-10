package cl.patitas.ecommerce.config;

import cl.patitas.ecommerce.security.JwtAuthenticationFilter;
import cl.patitas.ecommerce.security.RateLimitingFilter;
import cl.patitas.ecommerce.security.TenantResolverFilter;
import cl.patitas.ecommerce.security.TenantSecurityFilter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.util.matcher.AnyRequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private static final String CSP_POLICY =
        "default-src 'self'; "
            + "script-src 'self'; "
            + "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            + "font-src 'self' https://fonts.gstatic.com; "
            + "img-src 'self' data: https:; "
            + "connect-src 'self' https://api-tienda.fodtech.cl https://webpay3gint.transbank.cl https://webpay3g.transbank.cl; "
            + "form-action 'self' https://webpay3gint.transbank.cl https://webpay3g.transbank.cl; "
            + "frame-ancestors 'none'; "
            + "object-src 'none'; "
            + "base-uri 'self'";

    private final TenantResolverFilter tenantResolverFilter;
    private final TenantSecurityFilter tenantSecurityFilter;
    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final RateLimitingFilter rateLimitingFilter;
    private final List<String> allowedOrigins;

    public SecurityConfig(
        TenantResolverFilter tenantResolverFilter,
        TenantSecurityFilter tenantSecurityFilter,
        JwtAuthenticationFilter jwtAuthenticationFilter,
        RateLimitingFilter rateLimitingFilter,
        @Value("${app.cors.allowed-origins:http://localhost:5173}") String allowedOriginsCsv
    ) {
        this.tenantResolverFilter = tenantResolverFilter;
        this.tenantSecurityFilter = tenantSecurityFilter;
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.rateLimitingFilter = rateLimitingFilter;
        this.allowedOrigins = Arrays.stream(allowedOriginsCsv.split(","))
            .map(String::trim)
            .filter(s -> !s.isEmpty())
            .toList();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(ex -> ex.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
            .headers(headers -> headers
                .contentSecurityPolicy(csp -> csp.policyDirectives(CSP_POLICY))
                .frameOptions(frame -> frame.deny())
                .contentTypeOptions(contentType -> {})
                .httpStrictTransportSecurity(hsts -> hsts
                    .requestMatcher(AnyRequestMatcher.INSTANCE)
                    .includeSubDomains(true)
                    .maxAgeInSeconds(31536000)
                )
                .referrerPolicy(referrer -> referrer
                    .policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN)
                )
                .permissionsPolicyHeader(permissions -> permissions
                    .policy("camera=(), microphone=(), geolocation=()")
                )
            )
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(
                    HttpMethod.POST,
                    "/api/v1/auth/register",
                    "/api/v1/auth/login",
                    "/api/v1/auth/refresh",
                    "/api/v1/auth/logout"
                ).permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/products/**", "/api/v1/media/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/categories/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/delivery-slots/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/storefront/config", "/api/v1/public/tenant").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/platform/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/coupons/validate").authenticated()
                .requestMatchers(HttpMethod.POST, "/api/v1/orders/cart/validate").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/orders").authenticated()
                .requestMatchers(HttpMethod.GET, "/api/v1/orders/my-orders").authenticated()
                .requestMatchers(HttpMethod.GET, "/api/v1/orders/track/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/orders/{orderNumber}").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/delivery/*").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/delivery/*/confirm").permitAll()
                .requestMatchers("/api/v1/payments/**").permitAll()
                .requestMatchers("/api/v1/superadmin/**").hasRole("SUPER_ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/v1/admin/orders", "/api/v1/admin/dispatch-routes", "/api/v1/admin/drivers").hasAnyRole("ADMIN", "OPERATOR")
                .requestMatchers(HttpMethod.PATCH, "/api/v1/admin/orders/*/delivery").hasAnyRole("ADMIN", "OPERATOR")
                .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                .requestMatchers("/api/v1/subscriptions/**", "/api/v1/auth/me", "/api/v1/auth/profile", "/api/v1/auth/password").authenticated()
                .anyRequest().authenticated()
            )
            .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(tenantSecurityFilter, JwtAuthenticationFilter.class)
            .addFilterBefore(rateLimitingFilter, JwtAuthenticationFilter.class)
            .addFilterBefore(tenantResolverFilter, RateLimitingFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        java.util.List<String> patterns = new java.util.ArrayList<>(allowedOrigins);
        if (!patterns.contains("https://*.tienda.fodtech.cl")) {
            patterns.add("https://*.tienda.fodtech.cl");
        }
        if (!patterns.contains("https://*.fodtech.cl")) {
            patterns.add("https://*.fodtech.cl");
        }
        config.setAllowedOriginPatterns(patterns);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of(
            "Content-Type",
            "Accept",
            "X-Requested-With",
            "Origin",
            "Authorization",
            "X-Tenant-Slug"
        ));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }
}
