package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.config.DeliveryProperties;
import cl.patitas.ecommerce.config.StoreProperties;
import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.entity.TenantPayment;
import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.dto.TenantDtos.*;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.OrderRepository;
import cl.patitas.ecommerce.repository.ProductRepository;
import cl.patitas.ecommerce.repository.TenantPaymentRepository;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.repository.UserRepository;
import cl.patitas.ecommerce.security.InputSanitizer;
import cl.patitas.ecommerce.security.TenantContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class TenantService {

    private static final BigDecimal DEFAULT_MONTHLY_FEE_CLP = new BigDecimal("29990.00");

    private final TenantRepository tenantRepository;
    private final TenantPaymentRepository tenantPaymentRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final OrderRepository orderRepository;
    private final PasswordEncoder passwordEncoder;
    private final InputSanitizer inputSanitizer;
    private final DeliveryProperties deliveryProperties;
    private final StoreProperties storeProperties;
    private final Clock clock;

    public TenantService(
        TenantRepository tenantRepository,
        TenantPaymentRepository tenantPaymentRepository,
        UserRepository userRepository,
        ProductRepository productRepository,
        OrderRepository orderRepository,
        PasswordEncoder passwordEncoder,
        InputSanitizer inputSanitizer,
        DeliveryProperties deliveryProperties,
        StoreProperties storeProperties,
        Clock clock
    ) {
        this.tenantRepository = tenantRepository;
        this.tenantPaymentRepository = tenantPaymentRepository;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
        this.orderRepository = orderRepository;
        this.passwordEncoder = passwordEncoder;
        this.inputSanitizer = inputSanitizer;
        this.deliveryProperties = deliveryProperties;
        this.storeProperties = storeProperties;
        this.clock = clock;
    }

    public boolean isWebpayEnabled(Tenant tenant) {
        if (tenant == null) {
            return false;
        }
        String env = tenant.getWebpayEnv();
        boolean isProd = "PRODUCTION".equalsIgnoreCase(env) || "LIVE".equalsIgnoreCase(env);
        return isProd && hasText(tenant.getWebpayCommerceCode());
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
            tenant.getLogoUrl(),
            tenant.getTagline(),
            tenant.getAnnouncementBar(),
            tenant.getHeroTitle(),
            tenant.getHeroSubtitle(),
            tenant.getHeroImageUrl(),
            tenant.isAllowClientAdmin(),
            isWebpayEnabled(tenant),
            deliveryProperties.shippingCostClp(),
            deliveryProperties.freeShippingThresholdClp(),
            deliveryProperties.timeWindow(),
            storeProperties.pickupAddress(),
            hasText(tenant.getDeliveryDaysLabel()) ? tenant.getDeliveryDaysLabel() : "Lun / Mié / Vie",
            hasText(tenant.getDeliveryDaysOfWeek()) ? tenant.getDeliveryDaysOfWeek() : "1,3,5",
            tenant.getBankTransferInfo(),
            tenant.getReturnPolicy()
        );
    }

    @Transactional(readOnly = true)
    public List<PlatformDemoTenantResponse> listPublicDemoTenants() {
        return tenantRepository.findAllByOrderByIdAsc().stream()
            .filter(Tenant::isActive)
            .map(t -> new PlatformDemoTenantResponse(
                t.getSlug(),
                t.getName(),
                t.getTagline(),
                t.getPrimaryColor(),
                t.getLogoUrl(),
                t.getPlan()
            ))
            .toList();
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
        LocalDate today = LocalDate.now(clock);
        LocalDate renewalHorizon = today.plusDays(7);

        List<Tenant> tenants = tenantRepository.findAll();
        long totalTenants = tenants.size();
        long activeTenants = tenants.stream().filter(Tenant::isActive).count();
        long suspendedTenants = totalTenants - activeTenants;

        BigDecimal monthlyRecurringRevenueClp = BigDecimal.ZERO;
        long overdueTenantsCount = 0L;
        long upcomingRenewalsCount = 0L;

        Map<String, Long> tenantsByPlan = new LinkedHashMap<>();
        tenantsByPlan.put("BASIC", 0L);
        tenantsByPlan.put("PRO", 0L);
        tenantsByPlan.put("ENTERPRISE", 0L);
        for (Tenant tenant : tenants) {
            String planKey = hasText(tenant.getPlan())
                ? tenant.getPlan().trim().toUpperCase(Locale.ROOT)
                : "PRO";
            tenantsByPlan.merge(planKey, 1L, Long::sum);

            if (tenant.isActive() && "PAID".equalsIgnoreCase(tenant.getBillingStatus())) {
                BigDecimal fee = tenant.getMonthlyFeeClp() != null
                    ? tenant.getMonthlyFeeClp()
                    : DEFAULT_MONTHLY_FEE_CLP;
                monthlyRecurringRevenueClp = monthlyRecurringRevenueClp.add(fee);
            }

            LocalDate dueDate = tenant.getNextBillingDate();
            boolean isOverdue = "OVERDUE".equalsIgnoreCase(tenant.getBillingStatus())
                || (dueDate != null && dueDate.isBefore(today));
            if (isOverdue) {
                overdueTenantsCount++;
            } else if (tenant.isActive() && dueDate != null && !dueDate.isAfter(renewalHorizon)) {
                upcomingRenewalsCount++;
            }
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
            monthlyRecurringRevenueClp,
            overdueTenantsCount,
            upcomingRenewalsCount,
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

        String cleanName = inputSanitizer.sanitizePlainText(request.name());
        LocalDate today = LocalDate.now(clock);

        Tenant tenant = new Tenant();
        tenant.setSlug(cleanSlug);
        tenant.setName(cleanName);
        tenant.setCustomDomain(cleanCustomDomain);
        tenant.setWhatsappNumber(inputSanitizer.sanitizePlainText(request.whatsappNumber()));
        tenant.setPrimaryColor(hasText(request.primaryColor()) ? request.primaryColor().trim() : "#10b981");
        tenant.setLogoUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.logoUrl()));
        tenant.setTagline(hasText(request.tagline()) ? inputSanitizer.sanitizePlainText(request.tagline()) : "Tienda Online · Chile");
        tenant.setAnnouncementBar(hasText(request.announcementBar()) ? inputSanitizer.sanitizePlainText(request.announcementBar()) : null);
        tenant.setHeroTitle(hasText(request.heroTitle()) ? inputSanitizer.sanitizePlainText(request.heroTitle()) : cleanName);
        tenant.setHeroSubtitle(hasText(request.heroSubtitle()) ? inputSanitizer.sanitizePlainText(request.heroSubtitle()) : "Explora nuestro catálogo disponible con pago seguro en línea.");
        tenant.setHeroImageUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.heroImageUrl()));
        tenant.setActive(true);
        tenant.setAllowClientAdmin(request.allowClientAdmin() == null || request.allowClientAdmin());
        tenant.setPlan(hasText(request.plan()) ? inputSanitizer.sanitizePlainText(request.plan()).toUpperCase(Locale.ROOT) : "PRO");
        tenant.setMonthlyFeeClp(request.monthlyFeeClp() != null ? request.monthlyFeeClp() : DEFAULT_MONTHLY_FEE_CLP);
        tenant.setBillingStatus("PAID");
        tenant.setNextBillingDate(today.plusDays(30));
        tenant.setGraceDays(request.graceDays() != null ? request.graceDays() : 3);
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
        if (request.tagline() != null) {
            tenant.setTagline(hasText(request.tagline()) ? inputSanitizer.sanitizePlainText(request.tagline()) : null);
        }
        if (request.announcementBar() != null) {
            tenant.setAnnouncementBar(hasText(request.announcementBar()) ? inputSanitizer.sanitizePlainText(request.announcementBar()) : null);
        }
        if (request.heroTitle() != null) {
            tenant.setHeroTitle(hasText(request.heroTitle()) ? inputSanitizer.sanitizePlainText(request.heroTitle()) : null);
        }
        if (request.heroSubtitle() != null) {
            tenant.setHeroSubtitle(hasText(request.heroSubtitle()) ? inputSanitizer.sanitizePlainText(request.heroSubtitle()) : null);
        }
        if (request.heroImageUrl() != null) {
            tenant.setHeroImageUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.heroImageUrl()));
        }
        if (hasText(request.plan())) {
            tenant.setPlan(inputSanitizer.sanitizePlainText(request.plan()).toUpperCase(Locale.ROOT));
        }
        if (request.monthlyFeeClp() != null) {
            tenant.setMonthlyFeeClp(request.monthlyFeeClp());
        }
        if (hasText(request.billingStatus())) {
            tenant.setBillingStatus(request.billingStatus().trim().toUpperCase(Locale.ROOT));
        }
        if (request.nextBillingDate() != null) {
            tenant.setNextBillingDate(request.nextBillingDate());
        }
        if (request.graceDays() != null) {
            tenant.setGraceDays(request.graceDays());
        }
        if (request.allowClientAdmin() != null) {
            tenant.setAllowClientAdmin(request.allowClientAdmin());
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
        if (request.deliveryDaysLabel() != null) {
            String cleanLabel = inputSanitizer.sanitizePlainText(request.deliveryDaysLabel());
            tenant.setDeliveryDaysLabel(cleanLabel.isBlank() ? null : cleanLabel);
        }
        if (request.deliveryDaysOfWeek() != null) {
            tenant.setDeliveryDaysOfWeek(normalizeDeliveryDaysOfWeek(request.deliveryDaysOfWeek()));
        }
        if (request.bankTransferInfo() != null) {
            tenant.setBankTransferInfo(sanitizeMultilinePlainText(inputSanitizer, request.bankTransferInfo()));
        }
        if (request.returnPolicy() != null) {
            tenant.setReturnPolicy(sanitizeMultilinePlainText(inputSanitizer, request.returnPolicy()));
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
        primaryAdmin.setPasswordChangedAt(OffsetDateTime.now(clock));
        userRepository.save(primaryAdmin);

        return new AdminPasswordResetResponse(
            tenantId,
            primaryAdmin.getEmail(),
            "Contraseña del administrador actualizada correctamente."
        );
    }

    @Transactional
    public TenantPaymentResponse recordTenantPayment(Long tenantId, RecordTenantPaymentRequest request) {
        Tenant tenant = tenantRepository.findById(tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Tienda no encontrada."));

        LocalDate today = LocalDate.now(clock);
        LocalDate currentNext = tenant.getNextBillingDate();
        LocalDate periodStart = (currentNext != null && currentNext.isAfter(today)) ? currentNext : today;
        LocalDate periodEnd = periodStart.plusDays(30L * request.monthsPaid());

        TenantPayment payment = new TenantPayment();
        payment.setTenantId(tenantId);
        payment.setAmountClp(request.amountClp());
        payment.setPaymentMethod(inputSanitizer.sanitizePlainText(request.paymentMethod()).toUpperCase(Locale.ROOT));
        payment.setReferenceCode(hasText(request.referenceCode()) ? inputSanitizer.sanitizePlainText(request.referenceCode()) : null);
        payment.setPeriodStart(periodStart);
        payment.setPeriodEnd(periodEnd);
        payment.setNotes(hasText(request.notes()) ? inputSanitizer.sanitizePlainText(request.notes()) : null);

        TenantPayment savedPayment = tenantPaymentRepository.save(payment);

        tenant.setNextBillingDate(periodEnd);
        tenant.setBillingStatus("PAID");
        tenant.setActive(true);
        tenantRepository.save(tenant);

        return toPaymentResponse(savedPayment);
    }

    @Transactional(readOnly = true)
    public List<TenantPaymentResponse> listTenantPayments(Long tenantId) {
        if (!tenantRepository.existsById(tenantId)) {
            throw new ResourceNotFoundException("Tienda no encontrada.");
        }
        return tenantPaymentRepository.findByTenantIdOrderByRecordedAtDesc(tenantId).stream()
            .map(this::toPaymentResponse)
            .toList();
    }

    private TenantPaymentResponse toPaymentResponse(TenantPayment p) {
        return new TenantPaymentResponse(
            p.getId(),
            p.getTenantId(),
            p.getAmountClp(),
            p.getPaymentMethod(),
            p.getReferenceCode(),
            p.getPeriodStart(),
            p.getPeriodEnd(),
            p.getNotes(),
            p.getRecordedAt()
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
            t.getTagline(),
            t.getAnnouncementBar(),
            t.getHeroTitle(),
            t.getHeroSubtitle(),
            t.getHeroImageUrl(),
            t.isActive(),
            t.isAllowClientAdmin(),
            t.getPlan(),
            t.getWebpayEnv(),
            hasText(t.getWebpayCommerceCode()) && hasText(t.getWebpayApiKey()),
            t.getMonthlyFeeClp(),
            t.getBillingStatus(),
            t.getNextBillingDate(),
            t.getGraceDays(),
            productCount,
            orderCount,
            t.getDeliveryDaysLabel(),
            t.getDeliveryDaysOfWeek(),
            t.getBankTransferInfo(),
            t.getReturnPolicy(),
            t.getCreatedAt()
        );
    }

    public static String normalizeDeliveryDaysOfWeek(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        java.util.TreeSet<Integer> sorted = new java.util.TreeSet<>();
        for (String token : raw.split(",")) {
            String trimmed = token.trim();
            if (trimmed.isEmpty()) continue;
            int day;
            try {
                day = Integer.parseInt(trimmed);
            } catch (NumberFormatException ex) {
                throw new BusinessValidationException("Días de reparto inválidos: usa números del 1 (Lun) al 7 (Dom).");
            }
            if (day < 1 || day > 7) {
                throw new BusinessValidationException("Días de reparto inválidos: usa números del 1 (Lun) al 7 (Dom).");
            }
            sorted.add(day);
        }
        if (sorted.isEmpty()) {
            throw new BusinessValidationException("Debes seleccionar al menos un día activo de reparto.");
        }
        return sorted.stream().map(String::valueOf).collect(java.util.stream.Collectors.joining(","));
    }

    public static String sanitizeMultilinePlainText(InputSanitizer sanitizer, String raw) {
        if (raw == null) {
            return null;
        }
        String normalized = raw.replace("\r\n", "\n").replace("\r", "\n");
        StringBuilder sb = new StringBuilder();
        for (String line : normalized.split("\n", -1)) {
            if (!sb.isEmpty()) {
                sb.append('\n');
            }
            String clean = sanitizer.sanitizePlainText(line);
            if (clean != null) {
                sb.append(clean);
            }
        }
        String result = sb.toString().trim();
        return result.isBlank() ? null : result;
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
