package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.config.ClockConfig;
import cl.patitas.ecommerce.config.DeliveryProperties;
import cl.patitas.ecommerce.domain.entity.*;
import cl.patitas.ecommerce.domain.enums.*;
import cl.patitas.ecommerce.dto.AdminDtos.*;
import cl.patitas.ecommerce.dto.OrderDtos.ConfirmDriverDeliveryRequest;
import cl.patitas.ecommerce.dto.OrderDtos.DriverDeliveryInfoResponse;
import cl.patitas.ecommerce.dto.OrderDtos.OrderItemResponse;
import cl.patitas.ecommerce.dto.OrderDtos.OrderResponse;
import cl.patitas.ecommerce.dto.ProductDtos.*;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.exception.ResourceConflictException;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.*;
import cl.patitas.ecommerce.security.InputSanitizer;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.security.TenantContext;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.TextStyle;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AdminDispatchService {


    private final CatalogTagRepository catalogTagRepository;
    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final CategoryRepository categoryRepository;
    private final CouponRepository couponRepository;
    private final UserRepository userRepository;
    private final StoreDriverRepository storeDriverRepository;
    private final CashClosureRepository cashClosureRepository;
    private final OrderRepository orderRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;
    private final TenantRepository tenantRepository;
    private final InventoryService inventoryService;
    private final OrderService orderService;
    private final DeliverySlotService deliverySlotService;
    private final AuditLogService auditLogService;
    private final CouponService couponService;
    private final PasswordEncoder passwordEncoder;
    private final DeliveryProperties deliveryProperties;
    private final InputSanitizer inputSanitizer;
    private final DtoMapper dtoMapper;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public AdminDispatchService(
        ProductRepository productRepository,
        ProductVariantRepository variantRepository,
        CategoryRepository categoryRepository,
        CouponRepository couponRepository,
        UserRepository userRepository,
        CatalogTagRepository catalogTagRepository,
        StoreDriverRepository storeDriverRepository,
        CashClosureRepository cashClosureRepository,
        OrderRepository orderRepository,
        SubscriptionRepository subscriptionRepository,
        PaymentTransactionRepository paymentTransactionRepository,
        TenantRepository tenantRepository,
        InventoryService inventoryService,
        OrderService orderService,
        DeliverySlotService deliverySlotService,
        AuditLogService auditLogService,
        CouponService couponService,
        PasswordEncoder passwordEncoder,
        DeliveryProperties deliveryProperties,
        InputSanitizer inputSanitizer,
        DtoMapper dtoMapper,
        ObjectMapper objectMapper,
        Clock clock
    ) {
        this.productRepository = productRepository;
        this.variantRepository = variantRepository;
        this.categoryRepository = categoryRepository;
        this.couponRepository = couponRepository;
        this.userRepository = userRepository;
        this.catalogTagRepository = catalogTagRepository;
        this.storeDriverRepository = storeDriverRepository;
        this.cashClosureRepository = cashClosureRepository;
        this.orderRepository = orderRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.paymentTransactionRepository = paymentTransactionRepository;
        this.tenantRepository = tenantRepository;
        this.inventoryService = inventoryService;
        this.orderService = orderService;
        this.deliverySlotService = deliverySlotService;
        this.auditLogService = auditLogService;
        this.couponService = couponService;
        this.passwordEncoder = passwordEncoder;
        this.deliveryProperties = deliveryProperties;
        this.inputSanitizer = inputSanitizer;
        this.dtoMapper = dtoMapper;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    private void requireClientAdminAllowed(Long tenantId) {
        Tenant tenant = tenantRepository.findById(tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Tienda no encontrada."));
        if (!tenant.isAllowClientAdmin()) {
            throw new AccessDeniedException(
                "Tu plan actual es Web Administrada por FodTech. El acceso de autogestión /admin está deshabilitado."
            );
        }
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> listAllProducts() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        return productRepository.findAllByTenantIdOrderByNameAsc(tenantId).stream()
            .map(dtoMapper::toProductResponse)
            .toList();
    }

    @Transactional
    public ProductResponse createProduct(ProductUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        String cleanSlug = inputSanitizer.sanitizePlainText(request.slug()).toLowerCase(Locale.ROOT);
        if (productRepository.existsByTenantIdAndSlug(tenantId, cleanSlug)) {
            throw new BusinessValidationException("Ya existe un producto con el slug: " + cleanSlug);
        }

        Product product = new Product();
        product.setTenantId(tenantId);
        applyProductFields(tenantId, product, request);

        if (request.variants() != null) {
            for (VariantUpsertRequest variantReq : request.variants()) {
                if (variantRepository.existsBySku(variantReq.sku().trim())) {
                    throw new BusinessValidationException("Ya existe una variante con SKU: " + variantReq.sku());
                }
                ProductVariant variant = new ProductVariant();
                applyVariantFields(variant, variantReq);
                product.addVariant(variant);
            }
        }

        Product saved = productRepository.save(product);
        return dtoMapper.toProductResponse(saved);
    }

    @Transactional
    public ProductResponse updateProduct(UUID productId, ProductUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Product product = productRepository.findWithVariantsByIdAndTenantId(productId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado."));

        String newSlug = inputSanitizer.sanitizePlainText(request.slug()).toLowerCase(Locale.ROOT);
        if (!product.getSlug().equals(newSlug) && productRepository.existsByTenantIdAndSlug(tenantId, newSlug)) {
            throw new BusinessValidationException("El slug ya está en uso: " + newSlug);
        }

        applyProductFields(tenantId, product, request);
        Product saved = productRepository.save(product);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "PRODUCT_UPDATED",
            "PRODUCT",
            saved.getSlug(),
            "Producto editado: " + saved.getName()
        );
        return dtoMapper.toProductResponse(saved);
    }

    @Transactional
    public ProductDeleteResponse deleteProduct(UUID productId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Product product = productRepository.findWithVariantsByIdAndTenantId(productId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado."));

        boolean hasOrders = orderRepository.existsOrderItemsForProduct(productId);
        boolean hasSubs = subscriptionRepository.existsByVariantProductId(productId);
        if (hasOrders || hasSubs) {
            product.setActive(false);
            productRepository.save(product);
            auditLogService.recordCurrentRequest(
                tenantId,
                resolveCurrentActorEmail(),
                "PRODUCT_ARCHIVED",
                "PRODUCT",
                product.getSlug(),
                "Producto archivado por tener pedidos o suscripciones previas"
            );
            return new ProductDeleteResponse(
                false,
                true,
                "Este producto tiene ventas o suscripciones registradas, por lo que fue archivado para preservar el historial."
            );
        }

        String slug = product.getSlug();
        productRepository.delete(product);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "PRODUCT_DELETED",
            "PRODUCT",
            slug,
            "Producto eliminado definitivamente del catálogo"
        );
        return new ProductDeleteResponse(true, false, "Producto eliminado definitivamente del catálogo.");
    }

    @Transactional
    public ProductResponse toggleProductActive(UUID productId, boolean active) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Product product = productRepository.findWithVariantsByIdAndTenantId(productId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado."));
        product.setActive(active);
        Product saved = productRepository.save(product);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "PRODUCT_STATUS_CHANGED",
            "PRODUCT",
            saved.getSlug(),
            "active=" + active
        );
        return dtoMapper.toProductResponse(saved);
    }

    @Transactional
    public ProductVariantResponse addVariant(UUID productId, VariantUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Product product = productRepository.findWithVariantsByIdAndTenantId(productId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado."));
        if (variantRepository.existsBySku(request.sku().trim())) {
            throw new BusinessValidationException("El SKU ya existe: " + request.sku());
        }

        ProductVariant variant = new ProductVariant();
        product.addVariant(variant);
        applyVariantFields(variant, request);
        productRepository.save(product);
        return dtoMapper.toVariantResponse(variant);
    }

    @Transactional
    public ProductVariantResponse updateVariant(UUID variantId, VariantUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        ProductVariant variant = variantRepository.findById(variantId)
            .filter(v -> tenantId.equals(v.getProduct().getTenantId()))
            .orElseThrow(() -> new ResourceNotFoundException("Variante no encontrada."));

        String newSku = inputSanitizer.sanitizePlainText(request.sku()).toUpperCase(Locale.ROOT);
        if (!variant.getSku().equals(newSku) && variantRepository.existsBySku(newSku)) {
            throw new BusinessValidationException("El SKU ya existe: " + newSku);
        }

        Integer prevPrice = variant.getPriceClp();
        Integer prevDiscount = variant.getSubscriptionDiscountPercent();
        applyVariantFields(variant, request);
        ProductVariant saved = variantRepository.save(variant);

        if (!Objects.equals(prevPrice, saved.getPriceClp())
            || !Objects.equals(prevDiscount, saved.getSubscriptionDiscountPercent())) {
            auditLogService.recordCurrentRequest(
                tenantId,
                resolveCurrentActorEmail(),
                "PRICE_CHANGED",
                "VARIANT",
                saved.getSku(),
                "Precio: " + prevPrice + " -> " + saved.getPriceClp()
                    + " | Descuento: " + prevDiscount + "% -> " + saved.getSubscriptionDiscountPercent() + "%"
            );
        }
        return dtoMapper.toVariantResponse(saved);
    }
    @Transactional
    public void deleteVariant(UUID variantId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        ProductVariant variant = variantRepository.findById(variantId)
            .filter(v -> tenantId.equals(v.getProduct().getTenantId()))
            .orElseThrow(() -> new ResourceNotFoundException("Variante no encontrada."));

        Product product = variant.getProduct();
        if (product.getVariants().size() <= 1) {
            throw new BusinessValidationException("El producto debe conservar al menos un formato o presentación.");
        }

        try {
            product.removeVariant(variant);
            variantRepository.delete(variant);
            variantRepository.flush();
        } catch (Exception ex) {
            throw new BusinessValidationException("No se puede eliminar este formato porque ya tiene pedidos o suscripciones asociadas.");
        }
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> listAllOrders() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        return orderRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId).stream()
            .map(dtoMapper::toOrderResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public OrderSummaryResponse getOrdersSummary() {
        return getOrdersSummary("ALL", null);
    }

    @Transactional(readOnly = true)
    public OrderSummaryResponse getOrdersSummary(String periodParam, LocalDate referenceDateParam) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);

        String period = normalizePeriod(periodParam);
        ZoneId santiago = ClockConfig.SANTIAGO_ZONE;
        LocalDate refDate = referenceDateParam != null
            ? referenceDateParam
            : LocalDate.now(clock.withZone(santiago));

        OffsetDateTime periodStart = null;
        OffsetDateTime periodEnd = null;
        switch (period) {
            case "DAILY" -> {
                periodStart = refDate.atStartOfDay(santiago).toOffsetDateTime();
                periodEnd = refDate.plusDays(1).atStartOfDay(santiago).toOffsetDateTime();
            }
            case "WEEKLY" -> {
                LocalDate monday = refDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                periodStart = monday.atStartOfDay(santiago).toOffsetDateTime();
                periodEnd = monday.plusDays(7).atStartOfDay(santiago).toOffsetDateTime();
            }
            case "MONTHLY" -> {
                LocalDate firstDay = refDate.withDayOfMonth(1);
                periodStart = firstDay.atStartOfDay(santiago).toOffsetDateTime();
                periodEnd = firstDay.plusMonths(1).atStartOfDay(santiago).toOffsetDateTime();
            }
            case "YEARLY" -> {
                LocalDate janFirst = refDate.withDayOfYear(1);
                periodStart = janFirst.atStartOfDay(santiago).toOffsetDateTime();
                periodEnd = janFirst.plusYears(1).atStartOfDay(santiago).toOffsetDateTime();
            }
            default -> {
                // ALL: sin límite temporal
            }
        }

        final OffsetDateTime rangeStart = periodStart;
        final OffsetDateTime rangeEnd = periodEnd;
        List<Order> allOrders = orderRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId);
        List<Order> filteredOrders = (rangeStart == null || rangeEnd == null)
            ? allOrders
            : allOrders.stream()
                .filter(o -> o.getCreatedAt() != null
                    && !o.getCreatedAt().isBefore(rangeStart)
                    && o.getCreatedAt().isBefore(rangeEnd))
                .toList();

        Map<String, Long> byStatus = new LinkedHashMap<>();
        long totalRevenue = 0L;
        long validOrdersCount = 0L;
        long shippingRevenue = 0L;
        long discountsTotal = 0L;
        long returnsTotal = 0L;
        long returnsCount = 0L;
        long pendingPaymentCount = 0L;
        long inDeliveryCount = 0L;
        long deliveredCount = 0L;

        Map<String, long[]> paymentMethodAgg = new LinkedHashMap<>();

        for (Order o : filteredOrders) {
            String statusKey = o.getOrderStatus() != null ? o.getOrderStatus().name() : "UNKNOWN";
            byStatus.merge(statusKey, 1L, Long::sum);

            boolean hasApprovedPayment = hasApprovedPayment(o);
            boolean isPaidValid = isPaidValidOrder(o, hasApprovedPayment);

            if (isPaidValid) {
                long orderTotal = o.getTotalClp() != null ? o.getTotalClp().longValue() : 0L;
                totalRevenue += orderTotal;
                validOrdersCount++;
                shippingRevenue += o.getShippingCostClp() != null ? o.getShippingCostClp().longValue() : 0L;
                long couponDiscount = o.getDiscountClp() != null ? o.getDiscountClp().longValue() : 0L;
                discountsTotal += couponDiscount + calculateSubscriptionSavings(o);

                String methodKey = resolveOrderPaymentMethodKey(o);
                long[] acc = paymentMethodAgg.computeIfAbsent(methodKey, k -> new long[2]);
                acc[0] += 1L;
                acc[1] += orderTotal;
            } else if (o.getOrderStatus() == OrderStatus.REFUNDED) {
                returnsCount++;
                returnsTotal += o.getTotalClp() != null ? o.getTotalClp().longValue() : 0L;
            }

            if (!hasApprovedPayment && o.getOrderStatus() == OrderStatus.CREATED) {
                pendingPaymentCount++;
            }
            if (o.getOrderStatus() == OrderStatus.PREPARING || o.getOrderStatus() == OrderStatus.OUT_FOR_DELIVERY) {
                inDeliveryCount++;
            }
            if (o.getOrderStatus() == OrderStatus.DELIVERED) {
                deliveredCount++;
            }
        }

        long averageTicket = validOrdersCount > 0 ? Math.round((double) totalRevenue / validOrdersCount) : 0L;
        List<PaymentMethodMetricDto> paymentBreakdown = paymentMethodAgg.entrySet().stream()
            .map(e -> new PaymentMethodMetricDto(e.getKey(), e.getValue()[0], e.getValue()[1]))
            .toList();
        List<TimeSeriesPointDto> timeBreakdown = buildTimeSeriesBreakdown(period, refDate, santiago, filteredOrders);

        return new OrderSummaryResponse(
            filteredOrders.size(),
            byStatus,
            totalRevenue,
            pendingPaymentCount,
            inDeliveryCount,
            deliveredCount,
            period,
            refDate,
            periodStart,
            periodEnd,
            totalRevenue,
            validOrdersCount,
            averageTicket,
            shippingRevenue,
            discountsTotal,
            returnsTotal,
            returnsCount,
            paymentBreakdown,
            timeBreakdown
        );
    }

    @Transactional
    public CashClosureResponse createCashClosure(CreateCashClosureRequest request, SecurityUser principal) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);

        ZoneId santiago = ClockConfig.SANTIAGO_ZONE;
        LocalDate closureDate = (request != null && request.closureDate() != null)
            ? request.closureDate()
            : LocalDate.now(clock.withZone(santiago));

        if (cashClosureRepository.existsByTenantIdAndClosureDate(tenantId, closureDate)) {
            throw new ResourceConflictException(
                "Ya existe un cierre de caja registrado para el día " + closureDate + "."
            );
        }

        OrderSummaryResponse daily = getOrdersSummary("DAILY", closureDate);
        long returnsTotal = daily.returnsTotal();
        long netTotal = daily.totalRevenue();
        long totalSales = netTotal + returnsTotal;
        int ordersCount = (int) daily.ordersCount();

        Map<String, Object> breakdownMap = new LinkedHashMap<>();
        breakdownMap.put("paymentMethods", daily.paymentMethodBreakdown());
        breakdownMap.put("shippingRevenue", daily.shippingRevenue());
        breakdownMap.put("discountsTotal", daily.discountsTotal());
        breakdownMap.put("returnsCount", daily.returnsCount());

        String breakdownJson;
        try {
            breakdownJson = objectMapper.writeValueAsString(breakdownMap);
        } catch (JsonProcessingException ex) {
            breakdownJson = "{}";
        }

        String cleanNotes = (request != null && request.notes() != null && !request.notes().isBlank())
            ? inputSanitizer.sanitizePlainText(request.notes())
            : null;

        CashClosure closure = new CashClosure();
        closure.setTenantId(tenantId);
        closure.setClosureDate(closureDate);
        closure.setPeriodStart(daily.periodStart());
        closure.setPeriodEnd(daily.periodEnd());
        closure.setTotalSales(totalSales);
        closure.setTotalReturns(returnsTotal);
        closure.setNetTotal(netTotal);
        closure.setOrdersCount(ordersCount);
        closure.setBreakdownJson(breakdownJson);
        closure.setNotes(cleanNotes);
        closure.setClosedByUserId(principal != null ? principal.getId() : null);
        closure.setClosedByEmail(resolveCurrentActorEmail());
        closure.setClosedAt(OffsetDateTime.now(clock));

        CashClosure saved = cashClosureRepository.save(closure);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "CASH_CLOSURE_CREATED",
            "CASH_CLOSURE",
            closureDate.toString(),
            "orders=" + ordersCount + "; totalSales=" + totalSales + "; returns=" + returnsTotal + "; net=" + netTotal
        );
        return toCashClosureResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<CashClosureResponse> listCashClosures() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        return cashClosureRepository.findAllByTenantIdOrderByClosureDateDescClosedAtDesc(tenantId).stream()
            .map(this::toCashClosureResponse)
            .toList();
    }

    @Transactional
    public void reopenCashClosure(UUID closureId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        CashClosure closure = cashClosureRepository.findByIdAndTenantId(closureId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Cierre de caja no encontrado."));

        String closureDateStr = closure.getClosureDate().toString();
        String details = "Cierre reabierto (net=" + closure.getNetTotal() + "; orders=" + closure.getOrdersCount() + ")";
        cashClosureRepository.delete(closure);

        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "CASH_CLOSURE_REOPENED",
            "CASH_CLOSURE",
            closureDateStr,
            details
        );
    }

    private CashClosureResponse toCashClosureResponse(CashClosure c) {
        return new CashClosureResponse(
            c.getId(),
            c.getClosureDate(),
            c.getPeriodStart(),
            c.getPeriodEnd(),
            c.getTotalSales(),
            c.getTotalReturns(),
            c.getNetTotal(),
            c.getOrdersCount(),
            c.getBreakdownJson(),
            c.getNotes(),
            c.getClosedByUserId(),
            c.getClosedByEmail(),
            c.getClosedAt()
        );
    }

    private String normalizePeriod(String raw) {
        if (raw == null || raw.isBlank()) {
            return "ALL";
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "DAILY", "WEEKLY", "MONTHLY", "YEARLY", "ALL" -> normalized;
            default -> throw new BusinessValidationException(
                "Período de métricas inválido. Usa DAILY, WEEKLY, MONTHLY, YEARLY o ALL."
            );
        };
    }

    private boolean hasApprovedPayment(Order o) {
        return o.getPaymentTransactions().stream()
            .anyMatch(tx -> tx.getStatus() == PaymentStatus.APPROVED);
    }

    private boolean isPaidValidOrder(Order o, boolean hasApprovedPayment) {
        return o.getOrderStatus() != OrderStatus.CANCELLED
            && o.getOrderStatus() != OrderStatus.REFUNDED
            && (hasApprovedPayment
                || o.getOrderStatus() == OrderStatus.CONFIRMED
                || o.getOrderStatus() == OrderStatus.PREPARING
                || o.getOrderStatus() == OrderStatus.OUT_FOR_DELIVERY
                || o.getOrderStatus() == OrderStatus.DELIVERED);
    }

    private long calculateSubscriptionSavings(Order order) {
        long savings = 0L;
        if (order.getItems() == null) {
            return 0L;
        }
        for (OrderItem item : order.getItems()) {
            if (item.isSubscription() && item.getVariant() != null && item.getVariant().getPriceClp() != null) {
                int regular = item.getVariant().getPriceClp();
                int charged = item.getUnitPriceClp() != null ? item.getUnitPriceClp() : regular;
                int qty = item.getQuantity() != null ? item.getQuantity() : 0;
                if (regular > charged && qty > 0) {
                    savings += (long) (regular - charged) * qty;
                }
            }
        }
        return savings;
    }

    private String resolveOrderPaymentMethodKey(Order order) {
        if (order.getPaymentTransactions() == null || order.getPaymentTransactions().isEmpty()) {
            return "SIN_REGISTRO";
        }
        PaymentTransaction tx = order.getPaymentTransactions().getFirst();
        return tx.getPaymentMethod() != null ? tx.getPaymentMethod().name() : "SIN_REGISTRO";
    }

    private List<TimeSeriesPointDto> buildTimeSeriesBreakdown(
        String period,
        LocalDate refDate,
        ZoneId santiago,
        List<Order> filteredOrders
    ) {
        Locale esCl = Locale.forLanguageTag("es-CL");
        Map<String, String> labels = new LinkedHashMap<>();
        Map<String, long[]> buckets = new LinkedHashMap<>();

        switch (period) {
            case "DAILY" -> {
                for (int h = 0; h < 24; h++) {
                    String key = String.format("%02d", h);
                    labels.put(key, key + ":00");
                    buckets.put(key, new long[3]);
                }
            }
            case "WEEKLY" -> {
                LocalDate monday = refDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                for (int i = 0; i < 7; i++) {
                    LocalDate d = monday.plusDays(i);
                    String key = d.toString();
                    String dayName = capitalizeShort(d.getDayOfWeek().getDisplayName(TextStyle.SHORT, esCl));
                    labels.put(key, dayName + " " + String.format("%02d", d.getDayOfMonth()));
                    buckets.put(key, new long[3]);
                }
            }
            case "MONTHLY" -> {
                LocalDate first = refDate.withDayOfMonth(1);
                int length = first.lengthOfMonth();
                for (int dNum = 1; dNum <= length; dNum++) {
                    LocalDate d = first.withDayOfMonth(dNum);
                    String key = d.toString();
                    labels.put(key, String.format("%02d", dNum));
                    buckets.put(key, new long[3]);
                }
            }
            case "YEARLY" -> {
                int year = refDate.getYear();
                for (int m = 1; m <= 12; m++) {
                    YearMonth ym = YearMonth.of(year, m);
                    String key = ym.toString();
                    String monthName = capitalizeShort(ym.getMonth().getDisplayName(TextStyle.SHORT, esCl));
                    labels.put(key, monthName);
                    buckets.put(key, new long[3]);
                }
            }
            default -> {
                // ALL: ordenar meses presentes cronológicamente
                filteredOrders.stream()
                    .map(Order::getCreatedAt)
                    .filter(Objects::nonNull)
                    .map(dt -> YearMonth.from(dt.atZoneSameInstant(santiago)))
                    .distinct()
                    .sorted()
                    .forEach(ym -> {
                        String key = ym.toString();
                        String monthName = capitalizeShort(ym.getMonth().getDisplayName(TextStyle.SHORT, esCl));
                        labels.put(key, monthName + " " + String.format("%02d", ym.getYear() % 100));
                        buckets.put(key, new long[3]);
                    });
            }
        }

        for (Order o : filteredOrders) {
            if (o.getCreatedAt() == null) continue;
            ZonedDateTime zdt = o.getCreatedAt().atZoneSameInstant(santiago);
            String key = switch (period) {
                case "DAILY" -> String.format("%02d", zdt.getHour());
                case "WEEKLY", "MONTHLY" -> zdt.toLocalDate().toString();
                default -> YearMonth.from(zdt).toString();
            };
            long[] acc = buckets.get(key);
            if (acc == null) continue;

            boolean isPaidValid = isPaidValidOrder(o, hasApprovedPayment(o));
            long amount = o.getTotalClp() != null ? o.getTotalClp().longValue() : 0L;
            if (isPaidValid) {
                acc[0] += amount;
                acc[1] += 1L;
            } else if (o.getOrderStatus() == OrderStatus.REFUNDED) {
                acc[2] += amount;
            }
        }

        List<TimeSeriesPointDto> points = new ArrayList<>(buckets.size());
        for (Map.Entry<String, long[]> entry : buckets.entrySet()) {
            long[] v = entry.getValue();
            points.add(new TimeSeriesPointDto(
                entry.getKey(),
                labels.getOrDefault(entry.getKey(), entry.getKey()),
                v[0],
                v[1],
                v[2]
            ));
        }
        return points;
    }

    private String capitalizeShort(String raw) {
        if (raw == null || raw.isBlank()) return "";
        String clean = raw.replace(".", "").trim();
        if (clean.isEmpty()) return "";
        return Character.toUpperCase(clean.charAt(0)) + clean.substring(1);
    }

    @Transactional
    public OrderResponse updateOrderStatus(UUID orderId, UpdateOrderStatusRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));

        if (isOrderLockedForMutation(order)) {
            throw new BusinessValidationException(
                "Esta orden ya fue entregada o su pago contra entrega fue aprobado y no puede modificarse."
            );
        }

        if (request.orderStatus() != OrderStatus.CANCELLED
            && orderStatusRank(request.orderStatus()) < orderStatusRank(order.getOrderStatus())) {
            throw new BusinessValidationException(
                "No se puede retroceder el estado del pedido."
            );
        }

        if (request.orderStatus() == OrderStatus.DELIVERED && isHomeDelivery(order)) {
            throw new BusinessValidationException(
                "Los pedidos con despacho a domicilio solo pueden marcarse como entregados desde el enlace del repartidor en ruta."
            );
        }

        if (request.orderStatus() == OrderStatus.OUT_FOR_DELIVERY
            && (order.getDriverName() == null || order.getDriverName().isBlank()
                || order.getDriverPhone() == null || order.getDriverPhone().isBlank())) {
            throw new BusinessValidationException(
                "Debes asignar un repartidor (nombre y WhatsApp) antes de marcar el pedido En Ruta."
            );
        }

        if (request.orderStatus() == OrderStatus.CANCELLED && isOrderCancellationLocked(order)) {
            auditLogService.recordCurrentRequest(
                tenantId,
                resolveCurrentActorEmail(),
                "ORDER_CANCEL_BLOCKED",
                "ORDER",
                order.getOrderNumber(),
                "Intento bloqueado de cancelar orden pagada o en curso (" + order.getOrderStatus() + ")"
            );
            throw new BusinessValidationException(
                "No se puede cancelar una orden ya pagada o en preparación/despacho."
            );
        }

        OrderStatus previous = order.getOrderStatus();
        order.setOrderStatus(request.orderStatus());
        if (request.orderStatus() == OrderStatus.PREPARING) {
            order.setDeliveryStatus(DeliveryStatus.PREPARING);
        } else if (request.orderStatus() == OrderStatus.OUT_FOR_DELIVERY) {
            order.setDeliveryStatus(DeliveryStatus.OUT_FOR_DELIVERY);
        } else if (request.orderStatus() == OrderStatus.DELIVERED) {
            order.setDeliveryStatus(DeliveryStatus.DELIVERED);
        }
        Order saved = orderRepository.save(order);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "ORDER_STATUS_CHANGED",
            "ORDER",
            saved.getOrderNumber(),
            previous + " -> " + saved.getOrderStatus()
        );
        return dtoMapper.toOrderResponse(saved);
    }

    @Transactional
    public OrderResponse updateOrderDelivery(UUID orderId, UpdateOrderDeliveryRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));

        if (order.getOrderStatus() == OrderStatus.CANCELLED) {
            throw new BusinessValidationException("No se puede despachar una orden cancelada.");
        }

        if (isOrderLockedForMutation(order)) {
            throw new BusinessValidationException(
                "Esta orden ya fue entregada o su pago contra entrega fue aprobado; no se puede retroceder ni editar el despacho."
            );
        }

        if (deliveryStatusRank(request.deliveryStatus()) < deliveryStatusRank(order.getDeliveryStatus())) {
            throw new BusinessValidationException(
                "No se puede retroceder el estado de despacho."
            );
        }

        if (request.deliveryStatus() == DeliveryStatus.DELIVERED && isHomeDelivery(order)) {
            throw new BusinessValidationException(
                "En pedidos con despacho a domicilio, la entrega solo puede ser confirmada por el repartidor en ruta."
            );
        }

        String effectiveDriverName = request.driverName() != null
            ? inputSanitizer.sanitizePlainText(request.driverName())
            : order.getDriverName();
        String effectiveDriverPhone = request.driverPhone() != null
            ? inputSanitizer.sanitizePlainText(request.driverPhone())
            : order.getDriverPhone();

        if ((request.deliveryStatus() == DeliveryStatus.OUT_FOR_DELIVERY
                || request.deliveryStatus() == DeliveryStatus.DELIVERED)
            && (effectiveDriverName == null || effectiveDriverName.isBlank()
                || effectiveDriverPhone == null || effectiveDriverPhone.isBlank())) {
            throw new BusinessValidationException(
                "Debes asignar un repartidor (nombre y WhatsApp) antes de pasar el pedido a En Ruta o Entregado."
            );
        }

        order.setDeliveryStatus(request.deliveryStatus());
        if (request.driverName() != null) {
            String cleanName = inputSanitizer.sanitizePlainText(request.driverName());
            order.setDriverName(cleanName.isBlank() ? null : cleanName);
        }
        if (request.driverPhone() != null) {
            String cleanPhone = inputSanitizer.sanitizePlainText(request.driverPhone());
            order.setDriverPhone(cleanPhone.isBlank() ? null : cleanPhone);
        }
        if (request.deliveryNotes() != null) {
            String cleanNotes = inputSanitizer.sanitizePlainText(request.deliveryNotes());
            order.setDeliveryNotes(cleanNotes.isBlank() ? null : cleanNotes);
        }

        if (request.deliveryStatus() == DeliveryStatus.PREPARING) {
            order.setOrderStatus(OrderStatus.PREPARING);
        } else if (request.deliveryStatus() == DeliveryStatus.OUT_FOR_DELIVERY) {
            order.setOrderStatus(OrderStatus.OUT_FOR_DELIVERY);
        } else if (request.deliveryStatus() == DeliveryStatus.DELIVERED) {
            order.setOrderStatus(OrderStatus.DELIVERED);
            if (order.getDeliveredAt() == null) {
                order.setDeliveredAt(OffsetDateTime.now(clock));
            }
        }
        if (order.getDeliveryToken() == null || order.getDeliveryToken().isBlank()) {
            order.setDeliveryToken(Order.generateSecureDeliveryToken());
        }

        Order saved = orderRepository.save(order);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "ORDER_DELIVERY_UPDATED",
            "ORDER",
            saved.getOrderNumber(),
            "Estado despacho=" + saved.getDeliveryStatus()
                + (saved.getDriverName() != null ? " | Repartidor=" + saved.getDriverName() : "")
        );
        return dtoMapper.toOrderResponse(saved);
    }

    @Transactional(readOnly = true)
    public DriverDeliveryInfoResponse getDriverDeliveryByToken(String token) {
        Long tenantId = TenantContext.requireTenantId();
        if (token == null || token.isBlank()) {
            throw new ResourceNotFoundException("Enlace de reparto inválido.");
        }
        Order order = orderRepository.findByTenantIdAndDeliveryToken(tenantId, token.trim())
            .orElseThrow(() -> new ResourceNotFoundException("Enlace de entrega no encontrado o pertenece a otra tienda."));

        String storeName = tenantRepository.findById(tenantId)
            .map(Tenant::getName)
            .orElse("Tienda Online");
        return toDriverDeliveryInfo(order, storeName);
    }

    @Transactional
    public DriverDeliveryInfoResponse confirmDriverDelivery(String token, ConfirmDriverDeliveryRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        if (token == null || token.isBlank()) {
            throw new ResourceNotFoundException("Enlace de reparto inválido.");
        }
        Order order = orderRepository.findByTenantIdAndDeliveryToken(tenantId, token.trim())
            .orElseThrow(() -> new ResourceNotFoundException("Enlace de entrega no encontrado o pertenece a otra tienda."));

        String storeName = tenantRepository.findById(tenantId)
            .map(Tenant::getName)
            .orElse("Tienda Online");

        if (order.getOrderStatus() == OrderStatus.CANCELLED) {
            throw new BusinessValidationException("Esta orden fue anulada y no puede confirmarse como entregada.");
        }

        if (order.getDeliveryStatus() == DeliveryStatus.DELIVERED) {
            return toDriverDeliveryInfo(order, storeName);
        }

        if (order.getDriverName() == null || order.getDriverName().isBlank()
            || order.getDriverPhone() == null || order.getDriverPhone().isBlank()) {
            throw new BusinessValidationException(
                "Este pedido aún no tiene repartidor asignado (nombre y WhatsApp). Asigna un repartidor antes de confirmar la entrega."
            );
        }

        String rawConfirmedBy = request != null ? inputSanitizer.sanitizePlainText(request.confirmedBy()) : null;
        String effectiveConfirmedBy = (rawConfirmedBy != null && !rawConfirmedBy.isBlank())
            ? rawConfirmedBy
            : (order.getDriverName() != null && !order.getDriverName().isBlank() ? order.getDriverName() : "Repartidor");

        if (request != null && request.notes() != null && !request.notes().isBlank()) {
            String cleanNote = inputSanitizer.sanitizePlainText(request.notes());
            String existingNotes = order.getDeliveryNotes();
            order.setDeliveryNotes(
                existingNotes != null && !existingNotes.isBlank()
                    ? existingNotes + " | Entrega: " + cleanNote
                    : cleanNote
            );
        }

        OffsetDateTime now = OffsetDateTime.now(clock);
        order.setDeliveryStatus(DeliveryStatus.DELIVERED);
        order.setOrderStatus(OrderStatus.DELIVERED);
        order.setDeliveredAt(now);
        order.setDeliveryConfirmedBy(effectiveConfirmedBy);

        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(order.getId())
            .orElse(null);
        boolean pendingCodCash = tx != null
            && (tx.getPaymentMethod() == PaymentMethod.CASH_ON_DELIVERY
                || tx.getPaymentMethod() == PaymentMethod.POS_ON_DELIVERY)
            && tx.getStatus() != PaymentStatus.APPROVED;
        if (pendingCodCash && tx.getStatus() != PaymentStatus.PENDING) {
            tx.setStatus(PaymentStatus.PENDING);
            paymentTransactionRepository.save(tx);
        }

        Order saved = orderRepository.save(order);
        auditLogService.recordCurrentRequest(
            tenantId,
            effectiveConfirmedBy,
            pendingCodCash ? "DELIVERY_CONFIRMED_PENDING_CASH_SETTLEMENT" : "DELIVERY_CONFIRMED_BY_DRIVER",
            "ORDER",
            saved.getOrderNumber(),
            pendingCodCash
                ? "Entrega al cliente confirmada por " + effectiveConfirmedBy
                    + "; contra entrega de " + order.getTotalClp() + " CLP pendiente de rendir en caja"
                : "Entrega confirmada en terreno por " + effectiveConfirmedBy
        );

        return toDriverDeliveryInfo(saved, storeName);
    }

    @Transactional
    public OrderResponse settleCodPayment(UUID orderId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));

        if (order.getOrderStatus() == OrderStatus.CANCELLED) {
            throw new BusinessValidationException("No se puede rendir el pago de una orden anulada.");
        }

        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada."));

        if (tx.getPaymentMethod() != PaymentMethod.CASH_ON_DELIVERY
            && tx.getPaymentMethod() != PaymentMethod.POS_ON_DELIVERY) {
            throw new BusinessValidationException("Este pedido no corresponde a pago contra entrega.");
        }

        if (tx.getStatus() == PaymentStatus.APPROVED) {
            return dtoMapper.toOrderResponse(order);
        }

        tx.setStatus(PaymentStatus.APPROVED);
        tx.setTransactionDate(OffsetDateTime.now(clock));
        tx.setAuthorizationCode("COD-" + order.getOrderNumber());
        paymentTransactionRepository.save(tx);

        if (order.getOrderStatus() == OrderStatus.CREATED) {
            order.setOrderStatus(OrderStatus.CONFIRMED);
        }

        Order saved = orderRepository.save(order);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "COD_PAYMENT_SETTLED_BY_ADMIN",
            "ORDER",
            saved.getOrderNumber(),
            "Rendición contra entrega confirmada en caja por " + tx.getAmountClp() + " CLP"
        );
        return dtoMapper.toOrderResponse(saved);
    }

    @Transactional
    public OrderResponse returnOrder(UUID orderId, ReturnOrderRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));

        if (order.getOrderStatus() != OrderStatus.DELIVERED) {
            throw new BusinessValidationException(
                "Solo se pueden registrar devoluciones en pedidos que ya fueron entregados."
            );
        }

        String cleanReason = inputSanitizer.sanitizePlainText(request.reason());
        if (cleanReason.isBlank()) {
            throw new BusinessValidationException("Debes indicar el motivo de la devolución.");
        }

        order.setOrderStatus(OrderStatus.REFUNDED);
        order.setReturnReason(cleanReason);
        order.setReturnedAt(OffsetDateTime.now(clock));
        order.setRestockedOnReturn(request.restock());

        if (request.restock()) {
            inventoryService.restockOrderItems(order);
        }

        Order saved = orderRepository.save(order);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "ORDER_RETURNED",
            "ORDER",
            saved.getOrderNumber(),
            "restock=" + request.restock() + "; reason=" + cleanReason
        );
        return dtoMapper.toOrderResponse(saved);
    }

    private DriverDeliveryInfoResponse toDriverDeliveryInfo(Order order, String storeName) {
        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(order.getId())
            .orElse(order.getPaymentTransactions().isEmpty() ? null : order.getPaymentTransactions().getFirst());

        PaymentMethod method = tx != null ? tx.getPaymentMethod() : PaymentMethod.WEBPAY_PLUS;
        PaymentStatus paymentStatus = tx != null ? tx.getStatus() : PaymentStatus.PENDING;
        boolean mustCollect = (method == PaymentMethod.CASH_ON_DELIVERY || method == PaymentMethod.POS_ON_DELIVERY)
            && paymentStatus != PaymentStatus.APPROVED
            && order.getOrderStatus() != OrderStatus.CANCELLED;
        int amountToCollect = mustCollect ? order.getTotalClp() : 0;

        List<OrderItemResponse> itemDtos = order.getItems().stream()
            .map(item -> new OrderItemResponse(
                item.getId(),
                item.getVariant().getId(),
                item.getVariant().getProduct().getName(),
                item.getVariant().getProduct().getBrand(),
                item.getVariant().getWeightKg(),
                item.getVariant().getSku(),
                item.getQuantity(),
                item.getUnitPriceClp(),
                item.getUnitPriceClp() * item.getQuantity(),
                item.isSubscription()
            ))
            .toList();

        return new DriverDeliveryInfoResponse(
            order.getOrderNumber(),
            storeName,
            order.getCustomerName(),
            order.getCustomerWhatsapp(),
            order.getShippingAddress(),
            order.getCommune(),
            order.getDeliveryType(),
            order.getScheduledDeliveryDate(),
            order.getDeliveryTimeWindow(),
            order.getOrderStatus(),
            order.getDeliveryStatus(),
            method,
            paymentStatus,
            order.getTotalClp(),
            amountToCollect,
            order.getDriverName(),
            order.getDeliveryNotes(),
            order.getDeliveredAt(),
            order.getDeliveryConfirmedBy(),
            itemDtos
        );
    }

    @Transactional
    public OrderResponse approveBankTransfer(UUID orderId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada."));

        if (tx.getPaymentMethod() != PaymentMethod.BANK_TRANSFER) {
            throw new BusinessValidationException("El pedido no fue pagado por transferencia bancaria.");
        }
        if (tx.getStatus() == PaymentStatus.APPROVED) {
            return dtoMapper.toOrderResponse(order);
        }
        if (tx.getStatus() != PaymentStatus.AWAITING_VERIFICATION && tx.getStatus() != PaymentStatus.PENDING) {
            throw new BusinessValidationException("La transferencia no está pendiente de verificación.");
        }

        inventoryService.reserveOrderStock(order);
        tx.setStatus(PaymentStatus.APPROVED);
        tx.setTransactionDate(OffsetDateTime.now(clock));
        tx.setAuthorizationCode("TRF-" + order.getOrderNumber());
        order.setOrderStatus(OrderStatus.CONFIRMED);

        paymentTransactionRepository.save(tx);
        Order saved = orderRepository.save(order);
        orderService.createSubscriptionsForOrder(saved, saved.getUser());
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "PAYMENT_APPROVED",
            "ORDER",
            saved.getOrderNumber(),
            "Transferencia aprobada por " + tx.getAmountClp() + " CLP"
        );
        return dtoMapper.toOrderResponse(saved);
    }

    @Transactional
    public OrderResponse rejectBankTransfer(UUID orderId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
        if (isOrderCancellationLocked(order)) {
            auditLogService.recordCurrentRequest(
                tenantId,
                resolveCurrentActorEmail(),
                "ORDER_CANCEL_BLOCKED",
                "ORDER",
                order.getOrderNumber(),
                "Intento bloqueado de rechazar orden ya pagada o en curso"
            );
            throw new BusinessValidationException("No se puede rechazar una orden pagada o en despacho.");
        }
        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada."));

        if (tx.getPaymentMethod() != PaymentMethod.BANK_TRANSFER) {
            throw new BusinessValidationException("El pedido no fue pagado por transferencia bancaria.");
        }

        tx.setStatus(PaymentStatus.REJECTED);
        tx.setTransactionDate(OffsetDateTime.now(clock));
        order.setOrderStatus(OrderStatus.CANCELLED);

        paymentTransactionRepository.save(tx);
        Order saved = orderRepository.save(order);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "PAYMENT_REJECTED",
            "ORDER",
            saved.getOrderNumber(),
            "Transferencia rechazada"
        );
        return dtoMapper.toOrderResponse(saved);
    }

    @Transactional(readOnly = true)
    public DispatchRouteResponse generateDispatchRoutes(LocalDate fromDate, LocalDate toDate) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        LocalDate today = ZonedDateTime.now(clock).withZoneSameInstant(ClockConfig.SANTIAGO_ZONE).toLocalDate();
        LocalDate effectiveFrom = fromDate != null ? fromDate : today;
        LocalDate effectiveTo = toDate != null ? toDate : effectiveFrom.plusDays(14);

        List<Order> deliveryOrders = orderRepository.findDeliveryOrdersInRange(tenantId, effectiveFrom, effectiveTo);

        Map<LocalDate, List<Order>> groupedByDate = deliveryOrders.stream()
            .filter(o -> DeliverySlotService.DELIVERY_DAYS.contains(o.getScheduledDeliveryDate().getDayOfWeek()))
            .collect(Collectors.groupingBy(
                Order::getScheduledDeliveryDate,
                TreeMap::new,
                Collectors.toList()
            ));

        List<DispatchDaySheetDto> sheets = new ArrayList<>();
        for (Map.Entry<LocalDate, List<Order>> entry : groupedByDate.entrySet()) {
            LocalDate date = entry.getKey();
            List<Order> orders = entry.getValue();

            List<DispatchStopDto> stops = new ArrayList<>();
            int totalAmount = 0;
            int totalCollectOnRoute = 0;

            for (Order order : orders) {
                PaymentTransaction tx = order.getPaymentTransactions().isEmpty()
                    ? null
                    : order.getPaymentTransactions().getFirst();

                PaymentMethod method = tx != null ? tx.getPaymentMethod() : PaymentMethod.WEBPAY_PLUS;
                PaymentStatus pStatus = tx != null ? tx.getStatus() : PaymentStatus.PENDING;

                boolean collectOnRoute = (method == PaymentMethod.CASH_ON_DELIVERY || method == PaymentMethod.POS_ON_DELIVERY)
                    && pStatus != PaymentStatus.APPROVED;
                int amountToCollect = collectOnRoute ? order.getTotalClp() : 0;

                totalAmount += order.getTotalClp();
                totalCollectOnRoute += amountToCollect;

                List<String> itemsSummary = order.getItems().stream()
                    .map(i -> i.getQuantity() + "x " + i.getVariant().getProduct().getName()
                        + " (" + i.getVariant().getWeightKg() + " kg)")
                    .toList();

                stops.add(new DispatchStopDto(
                    order.getId(),
                    order.getOrderNumber(),
                    order.getCustomerName(),
                    order.getCustomerWhatsapp(),
                    order.getShippingAddress(),
                    order.getCommune(),
                    order.getOrderStatus(),
                    method,
                    pStatus,
                    order.getTotalClp(),
                    amountToCollect,
                    itemsSummary
                ));
            }

            sheets.add(new DispatchDaySheetDto(
                date,
                deliverySlotService.formatDayHeader(date),
                deliveryProperties.timeWindow(),
                stops.size(),
                totalAmount,
                totalCollectOnRoute,
                stops
            ));
        }

        int totalScheduled = sheets.stream().mapToInt(DispatchDaySheetDto::totalOrders).sum();
        return new DispatchRouteResponse(effectiveFrom, effectiveTo, totalScheduled, sheets);
    }

    // --- Categorías ---

    @Transactional(readOnly = true)
    public List<CategoryResponse> listCategories() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        return categoryRepository.findAllByTenantIdOrderByNameAsc(tenantId).stream()
            .map(dtoMapper::toCategoryResponse)
            .toList();
    }

    @Transactional
    public CategoryResponse createCategory(CategoryUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        String cleanName = inputSanitizer.sanitizePlainText(request.name());
        String slugSource = (request.slug() != null && !request.slug().isBlank()) ? request.slug() : cleanName;
        String cleanSlug = slugify(slugSource);
        if (cleanSlug.isBlank()) {
            throw new BusinessValidationException("El slug de la categoría es inválido.");
        }
        if (categoryRepository.existsByTenantIdAndSlug(tenantId, cleanSlug)) {
            throw new BusinessValidationException("Ya existe una categoría con slug: " + cleanSlug);
        }

        Category category = new Category();
        category.setTenantId(tenantId);
        category.setName(cleanName);
        category.setSlug(cleanSlug);
        category.setDescription(request.description() != null && !request.description().isBlank()
            ? inputSanitizer.sanitizePlainText(request.description())
            : null);
        category.setImageUrl(request.imageUrl() != null && !request.imageUrl().isBlank()
            ? inputSanitizer.sanitizeSafeUrlOrReference(request.imageUrl())
            : null);
        category.setActive(request.active());

        return dtoMapper.toCategoryResponse(categoryRepository.save(category));
    }

    @Transactional
    public CategoryResponse updateCategory(UUID categoryId, CategoryUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Category category = categoryRepository.findByIdAndTenantId(categoryId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Categoría no encontrada."));

        String cleanName = inputSanitizer.sanitizePlainText(request.name());
        String slugSource = (request.slug() != null && !request.slug().isBlank()) ? request.slug() : cleanName;
        String cleanSlug = slugify(slugSource);
        if (!category.getSlug().equals(cleanSlug) && categoryRepository.existsByTenantIdAndSlug(tenantId, cleanSlug)) {
            throw new BusinessValidationException("Ya existe una categoría con slug: " + cleanSlug);
        }

        category.setName(cleanName);
        category.setSlug(cleanSlug);
        category.setDescription(request.description() != null && !request.description().isBlank()
            ? inputSanitizer.sanitizePlainText(request.description())
            : null);
        category.setImageUrl(request.imageUrl() != null && !request.imageUrl().isBlank()
            ? inputSanitizer.sanitizeSafeUrlOrReference(request.imageUrl())
            : null);
        category.setActive(request.active());

        return dtoMapper.toCategoryResponse(categoryRepository.save(category));
    }

    @Transactional
    public void deleteCategory(UUID categoryId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Category category = categoryRepository.findByIdAndTenantId(categoryId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Categoría no encontrada."));

        for (Product product : productRepository.findAllByTenantIdOrderByNameAsc(tenantId)) {
            if (product.getCategory() != null && categoryId.equals(product.getCategory().getId())) {
                product.setCategory(null);
                productRepository.save(product);
            }
        }

        String slug = category.getSlug();
        categoryRepository.delete(category);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "CATEGORY_DELETED",
            "CATEGORY",
            slug,
            "Categoría eliminada definitivamente: " + category.getName()
        );
    }


    // --- Características / Etiquetas de Catálogo ---

    @Transactional(readOnly = true)
    public List<CatalogTagDto> listCatalogTags() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        return catalogTagRepository.findAllByTenantIdOrderByGroupNameAscNameAsc(tenantId).stream()
                .map(dtoMapper::toCatalogTagDto)
                .toList();
    }

    @Transactional
    public CatalogTagDto createCatalogTag(CatalogTagUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        String cleanGroup = inputSanitizer.sanitizePlainText(request.groupName());
        String cleanName = inputSanitizer.sanitizePlainText(request.name());
        String cleanSlug = slugify(cleanGroup + "-" + cleanName);
        if (cleanSlug.isBlank()) {
            throw new BusinessValidationException("El nombre de la característica es inválido.");
        }
        if (catalogTagRepository.existsByTenantIdAndSlug(tenantId, cleanSlug)) {
            throw new BusinessValidationException("Ya existe esa característica en este grupo.");
        }

        CatalogTag tag = new CatalogTag();
        tag.setTenantId(tenantId);
        tag.setGroupName(cleanGroup);
        tag.setName(cleanName);
        tag.setSlug(cleanSlug);
        tag.setActive(request.active());
        return dtoMapper.toCatalogTagDto(catalogTagRepository.save(tag));
    }

    @Transactional
    public CatalogTagDto updateCatalogTag(UUID tagId, CatalogTagUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        CatalogTag tag = catalogTagRepository.findByIdAndTenantId(tagId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Característica no encontrada."));

        String cleanGroup = inputSanitizer.sanitizePlainText(request.groupName());
        String cleanName = inputSanitizer.sanitizePlainText(request.name());
        String cleanSlug = slugify(cleanGroup + "-" + cleanName);
        if (!tag.getSlug().equals(cleanSlug) && catalogTagRepository.existsByTenantIdAndSlug(tenantId, cleanSlug)) {
            throw new BusinessValidationException("Ya existe esa característica en este grupo.");
        }

        tag.setGroupName(cleanGroup);
        tag.setName(cleanName);
        tag.setSlug(cleanSlug);
        tag.setActive(request.active());
        return dtoMapper.toCatalogTagDto(catalogTagRepository.save(tag));
    }

    @Transactional
    public void deleteCatalogTag(UUID tagId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        CatalogTag tag = catalogTagRepository.findByIdAndTenantId(tagId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Característica no encontrada."));
        List<Product> tenantProducts = productRepository.findAllByTenantIdOrderByNameAsc(tenantId);
        for (Product product : tenantProducts) {
            if (product.getTags() != null && product.getTags().removeIf(t -> t.getId().equals(tagId))) {
                productRepository.save(product);
            }
        }
        catalogTagRepository.delete(tag);
    }

    // --- Cupones ---

    @Transactional(readOnly = true)
    public List<CouponResponse> listCoupons() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        return couponRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId).stream()
            .map(dtoMapper::toCouponResponse)
            .toList();
    }

    @Transactional
    public CouponResponse createCoupon(CouponUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        String code = couponService.normalizeCode(inputSanitizer.sanitizePlainText(request.code()));
        if (code.length() < 3) {
            throw new BusinessValidationException("El código del cupón debe tener al menos 3 caracteres.");
        }
        if (couponRepository.existsByTenantIdAndCodeIgnoreCase(tenantId, code)) {
            throw new BusinessValidationException("Ya existe un cupón con código: " + code);
        }
        validateCouponBusinessRules(request);

        Coupon coupon = new Coupon();
        coupon.setTenantId(tenantId);
        applyCouponFields(coupon, code, request);
        return dtoMapper.toCouponResponse(couponRepository.save(coupon));
    }

    @Transactional
    public CouponResponse updateCoupon(UUID couponId, CouponUpsertRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Coupon coupon = couponRepository.findByIdAndTenantId(couponId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Cupón no encontrado."));

        String code = couponService.normalizeCode(inputSanitizer.sanitizePlainText(request.code()));
        if (!coupon.getCode().equalsIgnoreCase(code) && couponRepository.existsByTenantIdAndCodeIgnoreCase(tenantId, code)) {
            throw new BusinessValidationException("Ya existe un cupón con código: " + code);
        }
        validateCouponBusinessRules(request);

        applyCouponFields(coupon, code, request);
        return dtoMapper.toCouponResponse(couponRepository.save(coupon));
    }

    @Transactional
    public void deleteCoupon(UUID couponId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Coupon coupon = couponRepository.findByIdAndTenantId(couponId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Cupón no encontrado."));
        coupon.setActive(false);
        couponRepository.save(coupon);
    }

    // --- Usuarios de la Tienda ---

    @Transactional(readOnly = true)
    public List<StoreUserResponse> listStoreUsers() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        return userRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId).stream()
            .filter(u -> u.getRole() != Role.ROLE_SUPER_ADMIN)
            .map(dtoMapper::toStoreUserResponse)
            .toList();
    }

    @Transactional
    public StoreUserResponse createStoreUser(CreateStoreUserRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);

        if (request.role() != Role.ROLE_OPERATOR && request.role() != Role.ROLE_ADMIN) {
            throw new BusinessValidationException("Solo puedes crear cuentas con rol Operador o Administrador de tienda.");
        }

        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByTenantIdAndEmailIgnoreCase(tenantId, normalizedEmail)) {
            throw new BusinessValidationException("Ya existe un usuario registrado con ese correo en esta tienda.");
        }

        User user = new User();
        user.setTenantId(tenantId);
        user.setFullName(inputSanitizer.sanitizePlainText(request.fullName()));
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setPhoneWhatsapp(request.phoneWhatsapp().trim());
        user.setRole(request.role());
        user.setEnabled(true);

        User saved = userRepository.save(user);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "USER_CREATED",
            "USER",
            saved.getEmail(),
            "Cuenta creada con rol " + saved.getRole()
        );
        return dtoMapper.toStoreUserResponse(saved);
    }

    @Transactional
    public StoreUserResponse updateStoreUserStatus(UUID targetUserId, boolean enabled, SecurityUser currentUser) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        if (currentUser != null && currentUser.getId().equals(targetUserId) && !enabled) {
            throw new BusinessValidationException("No puedes desactivar tu propia cuenta administrativa.");
        }

        User target = userRepository.findByIdAndTenantId(targetUserId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado en esta tienda."));
        if (target.getRole() == Role.ROLE_SUPER_ADMIN) {
            throw new AccessDeniedException("No puedes modificar una cuenta SuperAdmin.");
        }

        target.setEnabled(enabled);
        User saved = userRepository.save(target);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "USER_STATUS_CHANGED",
            "USER",
            saved.getEmail(),
            "enabled=" + enabled
        );
        return dtoMapper.toStoreUserResponse(saved);
    }

    // --- Repartidores Registrados de la Tienda ---

    @Transactional(readOnly = true)
    public List<StoreDriverResponse> listStoreDrivers() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        return storeDriverRepository.findAllByTenantIdOrderByActiveDescNameAsc(tenantId).stream()
            .map(this::toStoreDriverResponse)
            .toList();
    }

    @Transactional
    public StoreDriverResponse createStoreDriver(CreateStoreDriverRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        StoreDriver driver = new StoreDriver();
        driver.setTenantId(tenantId);
        driver.setName(inputSanitizer.sanitizePlainText(request.name()));
        driver.setPhone(inputSanitizer.sanitizePlainText(request.phone()));
        String vehicle = request.vehicleInfo() != null
            ? inputSanitizer.sanitizePlainText(request.vehicleInfo())
            : null;
        driver.setVehicleInfo(vehicle != null && !vehicle.isBlank() ? vehicle : null);
        driver.setActive(true);

        StoreDriver saved = storeDriverRepository.save(driver);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "DRIVER_CREATED",
            "DRIVER",
            saved.getName(),
            "Repartidor registrado (" + saved.getPhone() + ")"
        );
        return toStoreDriverResponse(saved);
    }

    @Transactional
    public StoreDriverResponse toggleStoreDriver(UUID driverId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        StoreDriver driver = storeDriverRepository.findByIdAndTenantId(driverId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Repartidor no encontrado en esta tienda."));
        driver.setActive(!driver.isActive());
        StoreDriver saved = storeDriverRepository.save(driver);
        auditLogService.recordCurrentRequest(
            tenantId,
            resolveCurrentActorEmail(),
            "DRIVER_STATUS_CHANGED",
            "DRIVER",
            saved.getName(),
            "active=" + saved.isActive()
        );
        return toStoreDriverResponse(saved);
    }


    @Transactional
    public ProductResponse toggleProductFeatured(UUID id, boolean featured) {
        Long tenantId = TenantContext.requireTenantId();
        Product product = productRepository.findWithVariantsByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado"));
        product.setFeatured(featured);
        return dtoMapper.toProductResponse(productRepository.save(product));
    }


    private StoreDriverResponse toStoreDriverResponse(StoreDriver driver) {
        return new StoreDriverResponse(
            driver.getId(),
            driver.getName(),
            driver.getPhone(),
            driver.getVehicleInfo(),
            driver.isActive(),
            driver.getCreatedAt()
        );
    }

    // --- Configuración de Tienda ---

    @Transactional(readOnly = true)
    public StoreSettingsResponse getStoreSettings() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Tenant t = tenantRepository.findById(tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Tienda no encontrada."));
        return toStoreSettings(t);
    }

    @Transactional
    public StoreSettingsResponse updateStoreSettings(UpdateStoreSettingsRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Tenant t = tenantRepository.findById(tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Tienda no encontrada."));

        if (request.name() != null && !request.name().isBlank()) {
            t.setName(inputSanitizer.sanitizePlainText(request.name()));
        }
        if (request.whatsappNumber() != null) {
            String clean = inputSanitizer.sanitizePlainText(request.whatsappNumber());
            t.setWhatsappNumber(clean.isBlank() ? null : clean);
        }
        if (request.primaryColor() != null && !request.primaryColor().isBlank()) {
            t.setPrimaryColor(request.primaryColor().trim());
        }
        if (request.logoUrl() != null) {
            t.setLogoUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.logoUrl()));
        }
        if (request.tagline() != null) {
            String clean = inputSanitizer.sanitizePlainText(request.tagline());
            t.setTagline(clean.isBlank() ? null : clean);
        }
        if (request.announcementBar() != null) {
            String clean = inputSanitizer.sanitizePlainText(request.announcementBar());
            t.setAnnouncementBar(clean.isBlank() ? null : clean);
        }
        if (request.heroTitle() != null) {
            String clean = inputSanitizer.sanitizePlainText(request.heroTitle());
            t.setHeroTitle(clean.isBlank() ? null : clean);
        }
        if (request.heroSubtitle() != null) {
            String clean = inputSanitizer.sanitizePlainText(request.heroSubtitle());
            t.setHeroSubtitle(clean.isBlank() ? null : clean);
        }
        if (request.heroImageUrl() != null) {
            t.setHeroImageUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.heroImageUrl()));
        }
        if (request.deliveryDaysLabel() != null) {
            String clean = inputSanitizer.sanitizePlainText(request.deliveryDaysLabel());
            t.setDeliveryDaysLabel(clean.isBlank() ? null : clean);
        }
        if (request.deliveryDaysOfWeek() != null) {
            t.setDeliveryDaysOfWeek(TenantService.normalizeDeliveryDaysOfWeek(request.deliveryDaysOfWeek()));
        }
        if (request.bankTransferInfo() != null) {
            t.setBankTransferInfo(TenantService.sanitizeMultilinePlainText(inputSanitizer, request.bankTransferInfo()));
        }
        if (request.returnPolicy() != null) {
            t.setReturnPolicy(TenantService.sanitizeMultilinePlainText(inputSanitizer, request.returnPolicy()));
        }

        return toStoreSettings(tenantRepository.save(t));
    }

    private int orderStatusRank(OrderStatus status) {
        if (status == null) return 0;
        return switch (status) {
            case CREATED -> 0;
            case CONFIRMED -> 1;
            case PREPARING -> 2;
            case OUT_FOR_DELIVERY -> 3;
            case DELIVERED -> 4;
            case CANCELLED -> 5;
            case REFUNDED -> 6;
        };
    }

    private int deliveryStatusRank(DeliveryStatus status) {
        if (status == null) return 0;
        return switch (status) {
            case PENDING -> 0;
            case PREPARING -> 1;
            case OUT_FOR_DELIVERY -> 2;
            case DELIVERED -> 3;
        };
    }

    private boolean isHomeDelivery(Order order) {
        return order.getDeliveryType() != DeliveryType.STORE_PICKUP;
    }

    private boolean isOrderLockedForMutation(Order order) {
        if (order.getOrderStatus() == OrderStatus.DELIVERED
            || order.getOrderStatus() == OrderStatus.REFUNDED
            || order.getDeliveryStatus() == DeliveryStatus.DELIVERED) {
            return true;
        }
        return order.getPaymentTransactions().stream()
            .anyMatch(tx -> (tx.getPaymentMethod() == PaymentMethod.CASH_ON_DELIVERY
                || tx.getPaymentMethod() == PaymentMethod.POS_ON_DELIVERY)
                && tx.getStatus() == PaymentStatus.APPROVED);
    }

    private boolean isOrderCancellationLocked(Order order) {
        if (order.getOrderStatus() == OrderStatus.PREPARING
            || order.getOrderStatus() == OrderStatus.OUT_FOR_DELIVERY
            || order.getOrderStatus() == OrderStatus.DELIVERED) {
            return true;
        }
        return order.getPaymentTransactions().stream()
            .anyMatch(tx -> tx.getStatus() == PaymentStatus.APPROVED);
    }

    private String resolveCurrentActorEmail() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return (auth != null && auth.getName() != null) ? auth.getName() : "admin";
    }

    private void validateCouponBusinessRules(CouponUpsertRequest request) {
        if (request.discountType() == CouponDiscountType.PERCENTAGE && request.discountValue() > 90) {
            throw new BusinessValidationException("El descuento porcentual máximo permitido es 90%.");
        }
        if (request.validFrom() != null && request.validUntil() != null
            && request.validUntil().isBefore(request.validFrom())) {
            throw new BusinessValidationException("La fecha de término debe ser posterior al inicio de vigencia.");
        }
    }

    private void applyCouponFields(Coupon coupon, String code, CouponUpsertRequest request) {
        coupon.setCode(code);
        coupon.setDescription(request.description() != null && !request.description().isBlank()
            ? inputSanitizer.sanitizePlainText(request.description())
            : null);
        coupon.setDiscountType(request.discountType());
        coupon.setDiscountValue(request.discountValue());
        coupon.setMinOrderClp(request.minOrderClp());
        coupon.setMaxUses(request.maxUses());
        coupon.setValidFrom(request.validFrom());
        coupon.setValidUntil(request.validUntil());
        coupon.setActive(request.active());
    }

    private String slugify(String raw) {
        String normalized = Normalizer.normalize(raw, Normalizer.Form.NFD)
            .replaceAll("[\\p{InCombiningDiacriticalMarks}]", "")
            .toLowerCase(Locale.ROOT)
            .replaceAll("[^a-z0-9-]+", "-")
            .replaceAll("^-+|-+$", "");
        return normalized.length() > 120 ? normalized.substring(0, 120) : normalized;
    }

    private StoreSettingsResponse toStoreSettings(Tenant t) {
        return new StoreSettingsResponse(
            t.getSlug(),
            t.getName(),
            t.getWhatsappNumber(),
            t.getPrimaryColor(),
            t.getLogoUrl(),
            t.getTagline(),
            t.getAnnouncementBar(),
            t.getHeroTitle(),
            t.getHeroSubtitle(),
            t.getHeroImageUrl(),
            t.getDeliveryDaysLabel(),
            t.getDeliveryDaysOfWeek(),
            t.getBankTransferInfo(),
            t.getReturnPolicy()
        );
    }

    private void applyProductFields(Long tenantId, Product product, ProductUpsertRequest request) {
        product.setName(inputSanitizer.sanitizePlainText(request.name()));
        product.setSlug(inputSanitizer.sanitizePlainText(request.slug()).toLowerCase(Locale.ROOT));
        product.setDescription(inputSanitizer.sanitizePlainText(request.description()));
        product.setPetType(request.petType() != null ? request.petType() : PetType.DOG);
        product.setLifeStage(request.lifeStage() != null ? request.lifeStage() : LifeStage.ADULT);
        product.setFoodType(request.foodType() != null ? request.foodType() : FoodType.DRY);
        product.setBrand(inputSanitizer.sanitizePlainText(request.brand()));
        product.setImageUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.imageUrl()));
        product.setActive(request.active());
        if (request.categoryId() != null) {
            Category category = categoryRepository.findByIdAndTenantId(request.categoryId(), tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("Categoría no encontrada en esta tienda."));
            product.setCategory(category);
        } else {
            product.setCategory(null);
        }
        if (request.tagIds() != null) {
            Set<CatalogTag> resolvedTags = request.tagIds().isEmpty()
                    ? new LinkedHashSet<>()
                    : new LinkedHashSet<>(catalogTagRepository.findAllByTenantIdAndIdIn(tenantId, request.tagIds()));
            product.setTags(resolvedTags);
        }
    }

    private void applyVariantFields(ProductVariant variant, VariantUpsertRequest request) {
        variant.setWeightKg(request.weightKg());
        String rawSku = request.sku() == null ? "" : inputSanitizer.sanitizePlainText(request.sku()).trim().toUpperCase(Locale.ROOT);
        if (rawSku.isBlank() || rawSku.matches("^(SKU|VAR)-\\d+$")) {
            Product parent = variant.getProduct();
            String brand = parent != null ? parent.getBrand() : null;
            String name = parent != null ? parent.getName() : null;
            variant.setSku(buildSmartSku(brand, name, request.weightKg()));
        } else {
            variant.setSku(rawSku);
        }
        variant.setPriceClp(request.priceClp());
        variant.setSubscriptionDiscountPercent(request.subscriptionDiscountPercent());
        variant.setStock(request.stock());
    }

    private String buildSmartSku(String brand, String productName, java.math.BigDecimal weightKg) {
        String b = sanitizeSkuPart(brand, 3, "GEN");
        String p = sanitizeSkuPart(productName, 3, "PRD");
        String w;
        if (weightKg == null) {
            w = "1KG";
        } else if (weightKg.compareTo(java.math.BigDecimal.ONE) < 0) {
            int grams = weightKg.multiply(java.math.BigDecimal.valueOf(1000)).intValue();
            w = grams + "G";
        } else {
            String stripped = weightKg.stripTrailingZeros().toPlainString().replace(".", "P");
            w = stripped + "KG";
        }
        String baseSku = b + "-" + p + "-" + w;
        String candidate = baseSku;
        int suffix = 2;
        while (variantRepository.existsBySkuIgnoreCase(candidate)) {
            candidate = baseSku + "-V" + suffix;
            suffix++;
        }
        return candidate;
    }

    private String sanitizeSkuPart(String raw, int len, String fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        String normalized = java.text.Normalizer.normalize(raw, java.text.Normalizer.Form.NFD)
                .replaceAll("[^\\p{ASCII}]", "")
                .replaceAll("[^A-Za-z0-9]", "")
                .toUpperCase();
        if (normalized.isEmpty()) return fallback;
        return normalized.length() >= len ? normalized.substring(0, len) : normalized;
    }
}