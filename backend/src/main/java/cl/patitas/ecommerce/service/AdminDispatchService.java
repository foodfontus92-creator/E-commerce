package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.config.ClockConfig;
import cl.patitas.ecommerce.config.DeliveryProperties;
import cl.patitas.ecommerce.domain.entity.Order;
import cl.patitas.ecommerce.domain.entity.PaymentTransaction;
import cl.patitas.ecommerce.domain.entity.Product;
import cl.patitas.ecommerce.domain.entity.ProductVariant;
import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.enums.DeliveryStatus;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.domain.enums.PaymentMethod;
import cl.patitas.ecommerce.domain.enums.PaymentStatus;
import cl.patitas.ecommerce.dto.AdminDtos.*;
import cl.patitas.ecommerce.dto.OrderDtos.OrderResponse;
import cl.patitas.ecommerce.dto.ProductDtos.*;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.OrderRepository;
import cl.patitas.ecommerce.repository.PaymentTransactionRepository;
import cl.patitas.ecommerce.repository.ProductRepository;
import cl.patitas.ecommerce.repository.ProductVariantRepository;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.security.InputSanitizer;
import cl.patitas.ecommerce.security.TenantContext;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class AdminDispatchService {

    private final ProductRepository productRepository;
    private final ProductVariantRepository variantRepository;
    private final OrderRepository orderRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;
    private final TenantRepository tenantRepository;
    private final InventoryService inventoryService;
    private final OrderService orderService;
    private final DeliverySlotService deliverySlotService;
    private final DeliveryProperties deliveryProperties;
    private final InputSanitizer inputSanitizer;
    private final DtoMapper dtoMapper;
    private final Clock clock;

    public AdminDispatchService(
        ProductRepository productRepository,
        ProductVariantRepository variantRepository,
        OrderRepository orderRepository,
        PaymentTransactionRepository paymentTransactionRepository,
        TenantRepository tenantRepository,
        InventoryService inventoryService,
        OrderService orderService,
        DeliverySlotService deliverySlotService,
        DeliveryProperties deliveryProperties,
        InputSanitizer inputSanitizer,
        DtoMapper dtoMapper,
        Clock clock
    ) {
        this.productRepository = productRepository;
        this.variantRepository = variantRepository;
        this.orderRepository = orderRepository;
        this.paymentTransactionRepository = paymentTransactionRepository;
        this.tenantRepository = tenantRepository;
        this.inventoryService = inventoryService;
        this.orderService = orderService;
        this.deliverySlotService = deliverySlotService;
        this.deliveryProperties = deliveryProperties;
        this.inputSanitizer = inputSanitizer;
        this.dtoMapper = dtoMapper;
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
        applyProductFields(product, request);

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

        applyProductFields(product, request);
        Product saved = productRepository.save(product);
        return dtoMapper.toProductResponse(saved);
    }

    @Transactional
    public void deleteProduct(UUID productId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Product product = productRepository.findWithVariantsByIdAndTenantId(productId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado."));
        product.setActive(false);
        productRepository.save(product);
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
        applyVariantFields(variant, request);
        product.addVariant(variant);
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

        applyVariantFields(variant, request);
        ProductVariant saved = variantRepository.save(variant);
        return dtoMapper.toVariantResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> listAllOrders() {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        return orderRepository.findAllByTenantIdOrderByCreatedAtDesc(tenantId).stream()
            .map(dtoMapper::toOrderResponse)
            .toList();
    }

    @Transactional
    public OrderResponse updateOrderStatus(UUID orderId, UpdateOrderStatusRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
        order.setOrderStatus(request.orderStatus());
        if (request.orderStatus() == OrderStatus.PREPARING) {
            order.setDeliveryStatus(DeliveryStatus.PREPARING);
        } else if (request.orderStatus() == OrderStatus.OUT_FOR_DELIVERY) {
            order.setDeliveryStatus(DeliveryStatus.OUT_FOR_DELIVERY);
        } else if (request.orderStatus() == OrderStatus.DELIVERED) {
            order.setDeliveryStatus(DeliveryStatus.DELIVERED);
        }
        Order saved = orderRepository.save(order);
        return dtoMapper.toOrderResponse(saved);
    }

    @Transactional
    public OrderResponse updateOrderDelivery(UUID orderId, UpdateOrderDeliveryRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));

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

        if (order.getOrderStatus() != OrderStatus.CANCELLED) {
            if (request.deliveryStatus() == DeliveryStatus.PREPARING) {
                order.setOrderStatus(OrderStatus.PREPARING);
            } else if (request.deliveryStatus() == DeliveryStatus.OUT_FOR_DELIVERY) {
                order.setOrderStatus(OrderStatus.OUT_FOR_DELIVERY);
            } else if (request.deliveryStatus() == DeliveryStatus.DELIVERED) {
                order.setOrderStatus(OrderStatus.DELIVERED);
            }
        }

        Order saved = orderRepository.save(order);
        return dtoMapper.toOrderResponse(saved);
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
        return dtoMapper.toOrderResponse(saved);
    }

    @Transactional
    public OrderResponse rejectBankTransfer(UUID orderId) {
        Long tenantId = TenantContext.requireTenantId();
        requireClientAdminAllowed(tenantId);
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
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

        return toStoreSettings(tenantRepository.save(t));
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
            t.getHeroImageUrl()
        );
    }

    private void applyProductFields(Product product, ProductUpsertRequest request) {
        product.setName(inputSanitizer.sanitizePlainText(request.name()));
        product.setSlug(inputSanitizer.sanitizePlainText(request.slug()).toLowerCase(Locale.ROOT));
        product.setDescription(inputSanitizer.sanitizePlainText(request.description()));
        product.setPetType(request.petType());
        product.setLifeStage(request.lifeStage());
        product.setFoodType(request.foodType());
        product.setBrand(inputSanitizer.sanitizePlainText(request.brand()));
        product.setImageUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.imageUrl()));
        product.setActive(request.active());
    }

    private void applyVariantFields(ProductVariant variant, VariantUpsertRequest request) {
        variant.setWeightKg(request.weightKg());
        variant.setSku(inputSanitizer.sanitizePlainText(request.sku()).toUpperCase(Locale.ROOT));
        variant.setPriceClp(request.priceClp());
        variant.setSubscriptionDiscountPercent(request.subscriptionDiscountPercent());
        variant.setStock(request.stock());
    }
}
