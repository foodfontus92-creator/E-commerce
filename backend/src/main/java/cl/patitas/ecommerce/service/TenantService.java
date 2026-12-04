package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.dto.TenantDtos.*;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.repository.UserRepository;
import cl.patitas.ecommerce.security.InputSanitizer;
import cl.patitas.ecommerce.security.TenantContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
public class TenantService {

    private final TenantRepository tenantRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final InputSanitizer inputSanitizer;

    public TenantService(
        TenantRepository tenantRepository,
        UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        InputSanitizer inputSanitizer
    ) {
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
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
        return tenantRepository.findAllByOrderByIdAsc().stream()
            .map(this::toSummary)
            .toList();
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

        return toSummary(savedTenant);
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

        return toSummary(tenantRepository.save(tenant));
    }

    @Transactional
    public TenantSummaryResponse updateTenantStatus(Long tenantId, boolean active) {
        Tenant tenant = tenantRepository.findById(tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Tienda no encontrada."));
        tenant.setActive(active);
        return toSummary(tenantRepository.save(tenant));
    }

    private TenantSummaryResponse toSummary(Tenant t) {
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
            t.getCreatedAt()
        );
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
