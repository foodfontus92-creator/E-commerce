package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.config.ClockConfig;
import cl.patitas.ecommerce.config.DeliveryProperties;
import cl.patitas.ecommerce.config.StoreProperties;
import cl.patitas.ecommerce.domain.entity.*;
import cl.patitas.ecommerce.domain.enums.*;
import cl.patitas.ecommerce.dto.OrderDtos.CartValidationResponse;
import cl.patitas.ecommerce.dto.OrderDtos.CreateOrderRequest;
import cl.patitas.ecommerce.dto.OrderDtos.OrderItemRequest;
import cl.patitas.ecommerce.dto.OrderDtos.OrderResponse;
import cl.patitas.ecommerce.dto.OrderDtos.PublicOrderTrackingResponse;
import cl.patitas.ecommerce.dto.OrderDtos.ValidateCartRequest;
import cl.patitas.ecommerce.dto.OrderDtos.ValidatedCartLineResponse;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.exception.InsufficientStockException;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.*;
import cl.patitas.ecommerce.security.InputSanitizer;
import cl.patitas.ecommerce.security.OrderOwnershipGuard;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.security.TenantContext;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class OrderService {

    public record CreatedOrderResult(OrderResponse order, String guestAccessToken) {}

    private final OrderRepository orderRepository;
    private final ProductVariantRepository variantRepository;
    private final UserRepository userRepository;
    private final CouponRepository couponRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final DeliverySlotService deliverySlotService;
    private final CouponService couponService;
    private final AuditLogService auditLogService;
    private final DeliveryProperties deliveryProperties;
    private final StoreProperties storeProperties;
    private final OrderOwnershipGuard orderOwnershipGuard;
    private final InputSanitizer inputSanitizer;
    private final DtoMapper dtoMapper;
    private final Clock clock;

    public OrderService(
        OrderRepository orderRepository,
        ProductVariantRepository variantRepository,
        UserRepository userRepository,
        CouponRepository couponRepository,
        SubscriptionRepository subscriptionRepository,
        DeliverySlotService deliverySlotService,
        CouponService couponService,
        AuditLogService auditLogService,
        DeliveryProperties deliveryProperties,
        StoreProperties storeProperties,
        OrderOwnershipGuard orderOwnershipGuard,
        InputSanitizer inputSanitizer,
        DtoMapper dtoMapper,
        Clock clock
    ) {
        this.orderRepository = orderRepository;
        this.variantRepository = variantRepository;
        this.userRepository = userRepository;
        this.couponRepository = couponRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.deliverySlotService = deliverySlotService;
        this.couponService = couponService;
        this.auditLogService = auditLogService;
        this.deliveryProperties = deliveryProperties;
        this.storeProperties = storeProperties;
        this.orderOwnershipGuard = orderOwnershipGuard;
        this.inputSanitizer = inputSanitizer;
        this.dtoMapper = dtoMapper;
        this.clock = clock;
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public CreatedOrderResult createOrder(CreateOrderRequest request, SecurityUser currentUser) {
        if (currentUser == null) {
            throw new BadCredentialsException("Debes iniciar sesión para realizar una compra.");
        }
        if (currentUser.getRole() == Role.ROLE_ADMIN
            || currentUser.getRole() == Role.ROLE_OPERATOR
            || currentUser.getRole() == Role.ROLE_SUPER_ADMIN) {
            throw new AccessDeniedException("Las cuentas administrativas u operativas no pueden realizar compras.");
        }

        Long tenantId = TenantContext.requireTenantId();
        deliverySlotService.validateDeliveryDate(request.scheduledDeliveryDate(), request.deliveryType());

        String cleanAddress = inputSanitizer.sanitizePlainText(request.shippingAddress());
        String cleanCommune = inputSanitizer.sanitizePlainText(request.commune());

        if (request.deliveryType() == DeliveryType.DELIVERY) {
            if (isBlank(cleanAddress) || isBlank(cleanCommune)) {
                throw new BusinessValidationException("Para despacho a domicilio debes indicar dirección y comuna.");
            }
        }

        User user = userRepository.findByIdAndTenantId(currentUser.getId(), tenantId)
            .orElseThrow(() -> new BadCredentialsException("Tu cuenta no pertenece a esta tienda."));
        if (!user.isEnabled()) {
            throw new BadCredentialsException("Tu cuenta se encuentra deshabilitada.");
        }

        Order order = new Order();
        order.setTenantId(tenantId);
        order.setOrderNumber(generateOrderNumber());
        order.setUser(user);
        order.setCustomerName(inputSanitizer.sanitizePlainText(request.customerName()));
        order.setCustomerEmail(request.customerEmail().trim().toLowerCase());
        order.setCustomerWhatsapp(request.customerWhatsapp().trim());
        order.setDeliveryType(request.deliveryType());
        order.setScheduledDeliveryDate(request.scheduledDeliveryDate());

        if (request.deliveryType() == DeliveryType.STORE_PICKUP) {
            order.setShippingAddress(storeProperties.pickupAddress());
            order.setCommune("Providencia (Retiro en Tienda)");
            order.setDeliveryTimeWindow("10:00 - 19:00");
        } else {
            order.setShippingAddress(cleanAddress);
            order.setCommune(cleanCommune);
            order.setDeliveryTimeWindow(deliveryProperties.timeWindow());
        }

        int subtotal = 0;
        boolean reserveStockImmediately = request.paymentMethod() == PaymentMethod.CASH_ON_DELIVERY
            || request.paymentMethod() == PaymentMethod.POS_ON_DELIVERY;

        for (OrderItemRequest itemReq : request.items()) {
            ProductVariant variant = variantRepository.findByIdForUpdate(itemReq.variantId())
                .orElseThrow(() -> new ResourceNotFoundException("Variante no encontrada: " + itemReq.variantId()));

            if (!tenantId.equals(variant.getProduct().getTenantId())) {
                throw new ResourceNotFoundException("Variante no encontrada en esta tienda: " + itemReq.variantId());
            }
            if (!variant.getProduct().isActive()) {
                throw new BusinessValidationException("El producto " + variant.getProduct().getName() + " ya no está disponible.");
            }
            if (variant.getStock() < itemReq.quantity()) {
                throw new InsufficientStockException(
                    "Stock insuficiente para " + variant.getProduct().getName() + " (" + variant.getWeightKg() + " kg). Disponible: " + variant.getStock()
                );
            }

            if (reserveStockImmediately) {
                variant.setStock(variant.getStock() - itemReq.quantity());
            }

            int unitPrice = itemReq.isSubscription()
                ? variant.calculateSubscriptionPriceClp()
                : variant.getPriceClp();

            OrderItem item = new OrderItem();
            item.setVariant(variant);
            item.setQuantity(itemReq.quantity());
            item.setUnitPriceClp(unitPrice);
            item.setSubscription(itemReq.isSubscription());
            order.addItem(item);

            subtotal = Math.addExact(subtotal, Math.multiplyExact(unitPrice, itemReq.quantity()));
        }

        String appliedCouponCode = null;
        int discountClp = 0;
        if (!isBlank(request.couponCode())) {
            String normalizedCode = couponService.normalizeCode(request.couponCode());
            Coupon coupon = couponRepository.findByTenantIdAndCodeIgnoreCaseForUpdate(tenantId, normalizedCode)
                .orElseThrow(() -> new BusinessValidationException("El código promocional no existe en esta tienda."));
            discountClp = couponService.validateAndComputeDiscount(coupon, subtotal);
            coupon.setCurrentUses(coupon.getCurrentUses() + 1);
            couponRepository.save(coupon);
            appliedCouponCode = coupon.getCode();
        }

        int discountedSubtotal = Math.max(0, subtotal - discountClp);
        int shippingCost = (request.deliveryType() == DeliveryType.STORE_PICKUP
            || discountedSubtotal >= deliveryProperties.freeShippingThresholdClp())
            ? 0
            : deliveryProperties.shippingCostClp();

        int total = Math.addExact(discountedSubtotal, shippingCost);
        order.setSubtotalClp(subtotal);
        order.setCouponCode(appliedCouponCode);
        order.setDiscountClp(discountClp);
        order.setShippingCostClp(shippingCost);
        order.setTotalClp(total);

        PaymentTransaction tx = new PaymentTransaction();
        tx.setPaymentMethod(request.paymentMethod());
        tx.setAmountClp(total);

        switch (request.paymentMethod()) {
            case WEBPAY_PLUS -> {
                order.setOrderStatus(OrderStatus.CREATED);
                tx.setStatus(PaymentStatus.PENDING);
            }
            case BANK_TRANSFER -> {
                order.setOrderStatus(OrderStatus.CREATED);
                tx.setStatus(PaymentStatus.AWAITING_VERIFICATION);
                tx.setTransferReceiptUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.transferReceiptUrl()));
            }
            case CASH_ON_DELIVERY, POS_ON_DELIVERY -> {
                order.setOrderStatus(OrderStatus.CONFIRMED);
                tx.setStatus(PaymentStatus.PENDING);
                tx.setTransactionDate(OffsetDateTime.now(clock));
            }
            case DIGITAL_WALLET -> {
                order.setOrderStatus(OrderStatus.CREATED);
                tx.setStatus(PaymentStatus.PENDING);
                String provider = inputSanitizer.sanitizePlainText(request.walletProvider());
                tx.setWalletProvider(isBlank(provider) ? "MACH" : provider.toUpperCase());
            }
        }

        order.addPaymentTransaction(tx);
        Order saved = orderRepository.save(order);

        if (reserveStockImmediately) {
            createSubscriptionsForOrder(saved, user);
        }

        auditLogService.recordCurrentRequest(
            tenantId,
            user.getEmail(),
            "ORDER_CREATED",
            "ORDER",
            saved.getOrderNumber(),
            "Pedido creado total=" + total + " CLP" + (appliedCouponCode != null ? " cupón=" + appliedCouponCode : "")
        );

        return new CreatedOrderResult(dtoMapper.toOrderResponse(saved), null);
    }

    public void createSubscriptionsForOrder(Order order, User user) {
        if (user == null) {
            return;
        }
        DeliveryDay preferredDay = DeliveryDay.fromDayOfWeek(order.getScheduledDeliveryDate().getDayOfWeek());
        LocalDate nextBilling = order.getScheduledDeliveryDate().plusDays(30);

        for (OrderItem item : order.getItems()) {
            if (item.isSubscription()) {
                Subscription sub = new Subscription();
                sub.setTenantId(order.getTenantId());
                sub.setUser(user);
                sub.setVariant(item.getVariant());
                sub.setFrequencyDays(30);
                sub.setPreferredDeliveryDay(preferredDay);
                sub.setNextBillingDate(nextBilling);
                sub.setActive(true);
                subscriptionRepository.save(sub);
            }
        }
    }

    @Transactional(readOnly = true)
    public OrderResponse getByOrderNumber(String orderNumber, SecurityUser currentUser, String guestOrderCookie) {
        Long tenantId = TenantContext.requireTenantId();
        Order order = orderRepository.findByTenantIdAndOrderNumber(tenantId, orderNumber)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado: " + orderNumber));
        orderOwnershipGuard.assertCanAccessOrder(order, currentUser, guestOrderCookie);
        return dtoMapper.toOrderResponse(order);
    }

    @Transactional(readOnly = true)
    public PublicOrderTrackingResponse getPublicTracking(String orderNumber, String token, SecurityUser currentUser) {
        Long tenantId = TenantContext.requireTenantId();
        Order order = orderRepository.findByTenantIdAndOrderNumber(tenantId, orderNumber)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado: " + orderNumber));

        boolean isAuthorizedSession = currentUser != null
            && tenantId.equals(currentUser.getTenantId())
            && (currentUser.getRole() == Role.ROLE_ADMIN
                || currentUser.getRole() == Role.ROLE_OPERATOR
                || (order.getUser() != null && order.getUser().getId().equals(currentUser.getId())));

        if (!isAuthorizedSession) {
            UUID expectedToken = order.getTrackingToken();
            if (token == null || token.isBlank() || expectedToken == null) {
                throw new ResourceNotFoundException("Pedido no encontrado.");
            }
            byte[] providedBytes = token.trim().getBytes(StandardCharsets.UTF_8);
            byte[] expectedBytes = expectedToken.toString().getBytes(StandardCharsets.UTF_8);
            if (!MessageDigest.isEqual(providedBytes, expectedBytes)) {
                throw new ResourceNotFoundException("Pedido no encontrado.");
            }
        }

        return dtoMapper.toPublicTracking(order, isAuthorizedSession);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getMyOrders(UUID userId) {
        Long tenantId = TenantContext.requireTenantId();
        return orderRepository.findByTenantIdAndUserIdOrderByCreatedAtDesc(tenantId, userId).stream()
            .map(dtoMapper::toOrderResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public CartValidationResponse validateCart(ValidateCartRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        List<ValidatedCartLineResponse> lines = new java.util.ArrayList<>();
        boolean allValid = true;
        int subtotalClp = 0;

        for (OrderItemRequest itemReq : request.items()) {
            ProductVariant variant = variantRepository.findById(itemReq.variantId())
                .filter(v -> tenantId.equals(v.getProduct().getTenantId()))
                .orElse(null);

            if (variant == null) {
                allValid = false;
                lines.add(new ValidatedCartLineResponse(
                    itemReq.variantId(), null, null, null,
                    itemReq.quantity(), 0, 0, 0, false,
                    "Producto no disponible en esta tienda."
                ));
                continue;
            }

            Product product = variant.getProduct();
            int unitPrice = itemReq.isSubscription()
                ? variant.calculateSubscriptionPriceClp()
                : variant.getPriceClp();
            int lineSubtotal = Math.multiplyExact(unitPrice, itemReq.quantity());

            if (!product.isActive()) {
                allValid = false;
                lines.add(new ValidatedCartLineResponse(
                    variant.getId(), product.getName(), product.getBrand(), variant.getWeightKg(),
                    itemReq.quantity(), variant.getStock(), unitPrice, lineSubtotal, false,
                    "Producto deshabilitado temporalmente."
                ));
                continue;
            }

            boolean available = variant.getStock() >= itemReq.quantity();
            if (!available) {
                allValid = false;
            }
            subtotalClp = Math.addExact(subtotalClp, lineSubtotal);
            lines.add(new ValidatedCartLineResponse(
                variant.getId(),
                product.getName(),
                product.getBrand(),
                variant.getWeightKg(),
                itemReq.quantity(),
                variant.getStock(),
                unitPrice,
                lineSubtotal,
                available,
                available ? "OK" : "Stock insuficiente (disponible: " + variant.getStock() + ")"
            ));
        }

        int discountClp = 0;
        Boolean couponValid = null;
        String couponMessage = null;
        if (!isBlank(request.couponCode())) {
            String normalizedCode = couponService.normalizeCode(request.couponCode());
            try {
                Coupon coupon = couponRepository.findByTenantIdAndCodeIgnoreCase(tenantId, normalizedCode)
                    .orElseThrow(() -> new BusinessValidationException("El código promocional no existe en esta tienda."));
                discountClp = couponService.validateAndComputeDiscount(coupon, subtotalClp);
                couponValid = true;
                couponMessage = "Cupón aplicado correctamente.";
            } catch (BusinessValidationException ex) {
                couponValid = false;
                couponMessage = ex.getMessage();
            }
        }

        int discountedSubtotal = Math.max(0, subtotalClp - discountClp);
        boolean isStorePickup = request.deliveryType() == DeliveryType.STORE_PICKUP;
        int shippingCostClp = (isStorePickup || discountedSubtotal >= deliveryProperties.freeShippingThresholdClp())
            ? 0
            : deliveryProperties.shippingCostClp();
        int totalClp = Math.addExact(discountedSubtotal, shippingCostClp);

        return new CartValidationResponse(
            allValid,
            subtotalClp,
            discountClp,
            shippingCostClp,
            totalClp,
            couponValid,
            couponMessage,
            lines
        );
    }

    private String generateOrderNumber() {
        int year = ZonedDateTime.now(clock).withZoneSameInstant(ClockConfig.SANTIAGO_ZONE).getYear();
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        return "ORD-" + year + "-" + suffix;
    }

    private boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
