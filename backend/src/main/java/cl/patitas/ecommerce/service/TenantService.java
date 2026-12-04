package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.dto.TenantDtos.*;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.OrderRepository;
import cl.patitas.ecommerce.repository.ProductRepository;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.repository.UserRepository;
import cl.patitas.ecommerce.security.InputSanitizer;
import cl.patitas.ecommerce.security.TenantContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class TenantService {

    private final TenantRepository tenantRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final OrderRepository orderRepository;
    private final PasswordEncoder passwordEncoder;
    private final InputSanitizer inputSanitizer;

    public TenantService(
        TenantRepository tenantRepository,
        UserRepository userRepository,
        ProductRepository productRepository,
        OrderRepository orderRepository,
        PasswordEncoder passwordEncoder,
        InputSanitizer inputSanitizer
    ) {
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
        this.orderRepository = orderRepository;
        this.passwordEncoder = passwordEncoder;
        this.inputSanitizer = inputSanitizer;
    }

    @Transactional(readOnly = true)
    public StorefrontConfigResponse getActiveStorefrontConfig() {
        Long tenantId = TenantContext.requireTenantId();
        Tenant tenant = tenantRepository.findById(tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Tienda no encontrada."));

        return new StorefrontConfigResponse(
            tenant.getSlug(),
            tenant.getName(),
            tenant.getWhatsappNumber(),
            tenant.getPrimaryColor(),
            tenant.getLogoUrl()
        );
    }

    @Transactional(readOnly = true)
    public List<TenantSummaryResponse> listAllTenants() {
        Map<Long, Long> productCounts = toCountMap(productRepository.countProductsGroupedByTenant());
        Map<Long, Long> orderCounts = toCountMap(orderRepository.countOrdersGroupedByTenant());

        return tenantRepository.findAllByOrderByIdAsc().stream()
            .map(t -> toSummary(
                t,
                productCounts.getOrDefault(t.getId(), 0L),
                orderCounts.getOrDefault(t.getId(), 0L)
            ))
            .toList();
    }

    @Transactional(readOnly = true)
    public PlatformMetricsResponse getPlatformMetrics() {
        List<Tenant> tenants = tenantRepository.findAll();
        long totalTenants = tenants.size();
        long activeTenants = tenants.stream().filter(Tenant::isActive).count();
        long suspendedTenants = totalTenants - activeTenants;

        Map<String, Long> tenantsByPlan = new LinkedHashMap<>();
        tenantsByPlan.put("BASIC", 0L);
        tenantsByPlan.put("PRO", 0L);
        tenantsByPlan.put("ENTERPRISE", 0L);
        for (Tenant tenant : tenants) {
            String planKey = hasText(tenant.getPlan())
                ? tenant.getPlan().trim().toUpperCase(Locale.ROOT)
                : "PRO";
            tenantsByPlan.merge(planKey, 1L, Long::sum);
        }

        long totalGlobalOrders = orderRepository.count();
        Long rawRevenue = orderRepository.sumGrossRevenueClp();
        BigDecimal totalGrossRevenue = BigDecimal.valueOf(rawRevenue != null ? rawRevenue : 0L);

        return new PlatformMetricsResponse(
            totalTenants,
            activeTenants,
            suspendedTenants,
            totalGlobalOrders,
            totalGrossRevenue,
            tenantsByPlan
        );
    }

    @Transactional
    public TenantSummaryResponse createTenantWithAdmin(CreateTenantRequest request) {
        String cleanSlug = request.slug().trim().toLowerCase(Locale.ROOT);
        if (tenantRepository.existsBySlugIgnoreCase(cleanSlug)) {
            throw new BusinessValidationException("Ya existe una tienda con el slug: " + cleanSlug);
        }

        String cleanCustomDomain = cleanOptionalHost(request.customDomain());
        if (cleanCustomDomain != null && tenantRepository.existsByCustomDomainIgnoreCase(cleanCustomDomain)) {
            throw new BusinessValidationException("Ese dominio personalizado ya está asignado a otra tienda.");
        }

        Tenant tenant = new Tenant();
        tenant.setSlug(cleanSlug);
        tenant.setName(inputSanitizer.sanitizePlainText(request.name()));
        tenant.setCustomDomain(cleanCustomDomain);
        tenant.setWhatsappNumber(inputSanitizer.sanitizePlainText(request.whatsappNumber()));
        tenant.setPrimaryColor(hasText(request.primaryColor()) ? request.primaryColor().trim() : "#10b981");
        tenant.setLogoUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.logoUrl()));
        tenant.setActive(true);
        tenant.setPlan(hasText(request.plan()) ? inputSanitizer.sanitizePlainText(request.plan()).toUpperCase(Locale.ROOT) : "PRO");
        tenant.setWebpayCommerceCode(hasText(request.webpayCommerceCode()) ? request.webpayCommerceCode().trim() : null);
        tenant.setWebpayApiKey(hasText(request.webpayApiKey()) ? request.webpayApiKey().trim() : null);
        tenant.setWebpayEnv(hasText(request.webpayEnv()) ? request.webpayEnv().trim().toUpperCase(Locale.ROOT) : "TEST");

        Tenant savedTenant = tenantRepository.save(tenant);

        User admin = new User();
        admin.setTenantId(savedTenant.getId());
        admin.setFullName(inputSanitizer.sanitizePlainText(request.adminFullName()));
        admin.setEmail(request.adminEmail().trim().toLowerCase(Locale.ROOT));
        admin.setPasswordHash(passwordEncoder.encode(request.adminPassword()));
        admin.setPhoneWhatsapp(request.adminPhoneWhatsapp().trim());
        admin.setRole(Role.ROLE_ADMIN);
        userRepository.save(admin);

        return toSummary(savedTenant, 0L, 0L);
    }

    @Transactional
    public TenantSummaryResponse updateTenant(Long tenantId, UpdateTenantRequest request) {
        Tenant tenant = tenantRepository.findById(tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Tienda no encontrada."));

        if (hasText(request.name())) {
            tenant.setName(inputSanitizer.sanitizePlainText(request.name()));
        }
        if (request.customDomain() != null) {
            String cleanDomain = cleanOptionalHost(request.customDomain());
            if (cleanDomain != null
                && !cleanDomain.equalsIgnoreCase(tenant.getCustomDomain())
                && tenantRepository.existsByCustomDomainIgnoreCase(cleanDomain)) {
                throw new BusinessValidationException("Ese dominio personalizado ya está asignado a otra tienda.");
            }
            tenant.setCustomDomain(cleanDomain);
        }
        if (request.whatsappNumber() != null) {
            tenant.setWhatsappNumber(inputSanitizer.sanitizePlainText(request.whatsappNumber()));
        }
        if (hasText(request.primaryColor())) {
            tenant.setPrimaryColor(request.primaryColor().trim());
        }
        if (request.logoUrl() != null) {
            tenant.setLogoUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.logoUrl()));
        }
        if (hasText(request.plan())) {
            tenant.setPlan(inputSanitizer.sanitizePlainText(request.plan()).toUpperCase(Locale.ROOT));
        }
        if (request.active() != null) {
            tenant.setActive(request.active());
        }
        if (request.webpayCommerceCode() != null) {
            tenant.setWebpayCommerceCode(hasText(request.webpayCommerceCode()) ? request.webpayCommerceCode().trim() : null);
        }
        if (request.webpayApiKey() != null) {
            tenant.setWebpayApiKey(hasText(request.webpayApiKey()) ? request.webpayApiKey().trim() : null);
        }
        if (hasText(request.webpayEnv())) {
            tenant.setWebpayEnv(request.webpayEnv().trim().toUpperCase(Locale.ROOT));
        }

        Tenant saved = tenantRepository.save(tenant);
        return toSummary(
            saved,
            productRepository.countByTenantId(tenantId),
            orderRepository.countByTenantId(tenantId)
        );
    }

    @Transactional
    public TenantSummaryResponse updateTenantStatus(Long tenantId, boolean active) {
        Tenant tenant = tenantRepository.findById(tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Tienda no encontrada."));
        tenant.setActive(active);
        Tenant saved = tenantRepository.save(tenant);
        return toSummary(
            saved,
            productRepository.countByTenantId(tenantId),
            orderRepository.countByTenantId(tenantId)
        );
    }

    @Transactional
    public AdminPasswordResetResponse resetTenantAdminPassword(Long tenantId, String newPassword) {
        tenantRepository.findById(tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Tienda no encontrada."));

        User primaryAdmin = userRepository
            .findFirstByTenantIdAndRoleOrderByCreatedAtAsc(tenantId, Role.ROLE_ADMIN)
            .orElseThrow(() -> new ResourceNotFoundException("La tienda no tiene un administrador principal registrado."));

        primaryAdmin.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.save(primaryAdmin);

        return new AdminPasswordResetResponse(
            tenantId,
            primaryAdmin.getEmail(),
            "Contraseña del administrador actualizada correctamente."
        );
    }

    private TenantSummaryResponse toSummary(Tenant t, long productCount, long orderCount) {
        return new TenantSummaryResponse(
            t.getId(),
            t.getSlug(),
            t.getName(),
            t.getCustomDomain(),
            t.getWhatsappNumber(),
            t.getPrimaryColor(),
            t.getLogoUrl(),
            t.isActive(),
            t.getPlan(),
            t.getWebpayEnv(),
            hasText(t.getWebpayCommerceCode()) && hasText(t.getWebpayApiKey()),
            productCount,
            orderCount,
            t.getCreatedAt()
        );
    }

    private Map<Long, Long> toCountMap(List<Object[]> rows) {
        Map<Long, Long> map = new HashMap<>();
        for (Object[] row : rows) {
            if (row[0] instanceof Number tenantIdNum && row[1] instanceof Number countNum) {
                map.put(tenantIdNum.longValue(), countNum.longValue());
            }
        }
        return map;
    }

    private String cleanOptionalHost(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return inputSanitizer.sanitizePlainText(raw).toLowerCase(Locale.ROOT);
    }

    private boolean hasText(String s) {
        return s != null && !s.isBlank();
    }
}
