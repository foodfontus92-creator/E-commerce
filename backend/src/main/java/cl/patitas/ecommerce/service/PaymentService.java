package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.config.StoreProperties;
import cl.patitas.ecommerce.config.WebpayProperties;
import cl.patitas.ecommerce.domain.entity.Order;
import cl.patitas.ecommerce.domain.entity.PaymentTransaction;
import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.domain.enums.PaymentMethod;
import cl.patitas.ecommerce.domain.enums.PaymentStatus;
import cl.patitas.ecommerce.dto.OrderDtos.OrderResponse;
import cl.patitas.ecommerce.dto.PaymentDtos.*;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.OrderRepository;
import cl.patitas.ecommerce.repository.PaymentTransactionRepository;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.security.InputSanitizer;
import cl.patitas.ecommerce.security.OrderOwnershipGuard;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.security.TenantContext;
import cl.patitas.ecommerce.service.ReceiptStorageService.LoadedReceipt;
import cl.patitas.ecommerce.service.ReceiptStorageService.StoredReceipt;
import cl.patitas.ecommerce.service.WebpayGatewayClient.WebpayCredentials;
import cl.transbank.common.IntegrationType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.UUID;

@Service
public class PaymentService {

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);

    private final OrderRepository orderRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;
    private final TenantRepository tenantRepository;
    private final WebpayGatewayClient webpayGatewayClient;
    private final WebpayProperties webpayProperties;
    private final StoreProperties storeProperties;
    private final InventoryService inventoryService;
    private final OrderService orderService;
    private final OrderOwnershipGuard orderOwnershipGuard;
    private final InputSanitizer inputSanitizer;
    private final ReceiptStorageService receiptStorageService;
    private final AuditLogService auditLogService;
    private final DtoMapper dtoMapper;
    private final Clock clock;

    public PaymentService(
        OrderRepository orderRepository,
        PaymentTransactionRepository paymentTransactionRepository,
        TenantRepository tenantRepository,
        WebpayGatewayClient webpayGatewayClient,
        WebpayProperties webpayProperties,
        StoreProperties storeProperties,
        InventoryService inventoryService,
        OrderService orderService,
        OrderOwnershipGuard orderOwnershipGuard,
        InputSanitizer inputSanitizer,
        ReceiptStorageService receiptStorageService,
        AuditLogService auditLogService,
        DtoMapper dtoMapper,
        Clock clock
    ) {
        this.orderRepository = orderRepository;
        this.paymentTransactionRepository = paymentTransactionRepository;
        this.tenantRepository = tenantRepository;
        this.webpayGatewayClient = webpayGatewayClient;
        this.webpayProperties = webpayProperties;
        this.storeProperties = storeProperties;
        this.inventoryService = inventoryService;
        this.orderService = orderService;
        this.orderOwnershipGuard = orderOwnershipGuard;
        this.inputSanitizer = inputSanitizer;
        this.receiptStorageService = receiptStorageService;
        this.auditLogService = auditLogService;
        this.dtoMapper = dtoMapper;
        this.clock = clock;
    }

    @Transactional
    public WebpayInitResponse initWebpay(UUID orderId, SecurityUser currentUser, String guestOrderCookie) {
        Long tenantId = TenantContext.requireTenantId();
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
        orderOwnershipGuard.assertCanAccessOrder(order, currentUser, guestOrderCookie);

        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción de pago no encontrada para el pedido."));

        if (tx.getPaymentMethod() != PaymentMethod.WEBPAY_PLUS) {
            throw new BusinessValidationException("El pedido no fue creado con método de pago Webpay Plus.");
        }
        if (tx.getStatus() != PaymentStatus.PENDING) {
            throw new BusinessValidationException("La transacción ya fue procesada y no está en estado PENDING.");
        }

        String buyOrder = order.getOrderNumber();
        String sessionId = order.getId().toString().replace("-", "");
        WebpayCredentials credentials = resolveWebpayCredentials(order.getTenantId());

        WebpayGatewayClient.WebpayCreateResult result = webpayGatewayClient.create(
            buyOrder,
            sessionId,
            order.getTotalClp(),
            webpayProperties.returnUrl(),
            credentials
        );

        tx.setWebpayToken(result.token());
        paymentTransactionRepository.save(tx);

        return new WebpayInitResponse(order.getId(), order.getOrderNumber(), result.url(), result.token());
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public WebpayCommitResponse commitWebpay(WebpayCommitRequest request) {
        if (request.tokenWs() == null || request.tokenWs().isBlank()) {
            return handleAbortedWebpay(request);
        }

        PaymentTransaction tx = paymentTransactionRepository.findByWebpayTokenForUpdate(request.tokenWs())
            .orElseThrow(() -> new ResourceNotFoundException("No existe una transacción asociada al token_ws recibido."));

        Order order = orderRepository.findDetailedById(tx.getOrder().getId())
            .orElseThrow(() -> new ResourceNotFoundException("Pedido asociado no encontrado."));

        Long activeTenantId = TenantContext.getTenantId();
        if (activeTenantId != null && !activeTenantId.equals(order.getTenantId())) {
            throw new BusinessValidationException("El token de Webpay no corresponde a esta tienda.");
        }

        if (tx.getStatus() == PaymentStatus.APPROVED || tx.getStatus() == PaymentStatus.REJECTED) {
            boolean alreadyApproved = tx.getStatus() == PaymentStatus.APPROVED;
            return new WebpayCommitResponse(
                order.getId(),
                order.getOrderNumber(),
                alreadyApproved,
                tx.getStatus(),
                order.getOrderStatus(),
                tx.getAmountClp(),
                tx.getAuthorizationCode(),
                tx.getPaymentTypeCode(),
                tx.getInstallmentsNumber(),
                tx.getCardNumber(),
                tx.getTransactionDate(),
                alreadyApproved ? "Pago aprobado previamente." : "Transacción rechazada previamente."
            );
        }

        WebpayCredentials credentials = resolveWebpayCredentials(order.getTenantId());
        WebpayGatewayClient.WebpayCommitResult commitResult = webpayGatewayClient.commit(request.tokenWs(), credentials);
        tx.setAuthorizationCode(commitResult.authorizationCode());
        tx.setPaymentTypeCode(commitResult.paymentTypeCode());
        tx.setInstallmentsNumber(commitResult.installmentsNumber());
        tx.setCardNumber(commitResult.cardNumber());
        tx.setTransactionDate(parseTransbankDate(commitResult.transactionDate()));

        boolean buyOrderMatches = order.getOrderNumber().equals(commitResult.buyOrder());
        boolean amountMatches = Math.round(commitResult.amount()) == tx.getAmountClp().longValue();

        if (commitResult.approved() && buyOrderMatches && amountMatches) {
            inventoryService.reserveOrderStock(order);
            tx.setStatus(PaymentStatus.APPROVED);
            order.setOrderStatus(OrderStatus.CONFIRMED);
            orderRepository.save(order);
            paymentTransactionRepository.save(tx);
            orderService.createSubscriptionsForOrder(order, order.getUser());
            auditLogService.recordCurrentRequest(
                order.getTenantId(),
                order.getCustomerEmail(),
                "PAYMENT_APPROVED",
                "ORDER",
                order.getOrderNumber(),
                "Webpay autorizado por " + tx.getAmountClp() + " CLP"
            );

            return new WebpayCommitResponse(
                order.getId(),
                order.getOrderNumber(),
                true,
                tx.getStatus(),
                order.getOrderStatus(),
                tx.getAmountClp(),
                tx.getAuthorizationCode(),
                tx.getPaymentTypeCode(),
                tx.getInstallmentsNumber(),
                tx.getCardNumber(),
                tx.getTransactionDate(),
                "Pago aprobado con Webpay Plus. Tu pedido quedó confirmado."
            );
        }

        if (commitResult.approved() && (!buyOrderMatches || !amountMatches)) {
            log.error(
                "ALERTA DE SEGURIDAD Webpay: discrepancia en commit. orderNumber={} vs buyOrder={}, expectedAmount={} vs actualAmount={}",
                order.getOrderNumber(), commitResult.buyOrder(), tx.getAmountClp(), commitResult.amount()
            );
        }

        tx.setStatus(PaymentStatus.REJECTED);
        order.setOrderStatus(OrderStatus.CANCELLED);
        paymentTransactionRepository.save(tx);
        orderRepository.save(order);
        auditLogService.recordCurrentRequest(
            order.getTenantId(),
            order.getCustomerEmail(),
            "PAYMENT_REJECTED",
            "ORDER",
            order.getOrderNumber(),
            "Webpay rechazado"
        );

        return new WebpayCommitResponse(
            order.getId(),
            order.getOrderNumber(),
            false,
            tx.getStatus(),
            order.getOrderStatus(),
            tx.getAmountClp(),
            tx.getAuthorizationCode(),
            tx.getPaymentTypeCode(),
            tx.getInstallmentsNumber(),
            tx.getCardNumber(),
            tx.getTransactionDate(),
            "El pago fue rechazado o no superó la verificación de integridad. No se descontó stock."
        );
    }

    private WebpayCommitResponse handleAbortedWebpay(WebpayCommitRequest request) {
        PaymentTransaction tx = null;
        if (request.tbkToken() != null && !request.tbkToken().isBlank()) {
            tx = paymentTransactionRepository.findByWebpayTokenForUpdate(request.tbkToken()).orElse(null);
        }
        if (tx == null && request.tbkOrdenCompra() != null && !request.tbkOrdenCompra().isBlank()) {
            Long tenantId = TenantContext.requireTenantId();
            Order byOrderNumber = orderRepository.findByTenantIdAndOrderNumber(tenantId, request.tbkOrdenCompra()).orElse(null);
            if (byOrderNumber != null && !byOrderNumber.getPaymentTransactions().isEmpty()) {
                tx = byOrderNumber.getPaymentTransactions().getFirst();
            }
        }

        if (tx == null) {
            throw new BusinessValidationException("La compra en Webpay fue anulada o expiró antes de autorizarse.");
        }

        Order order = tx.getOrder();
        if (tx.getStatus() == PaymentStatus.PENDING) {
            tx.setStatus(PaymentStatus.REJECTED);
            tx.setTransactionDate(OffsetDateTime.now(clock));
            order.setOrderStatus(OrderStatus.CANCELLED);
            paymentTransactionRepository.save(tx);
            orderRepository.save(order);
        }

        return new WebpayCommitResponse(
            order.getId(),
            order.getOrderNumber(),
            false,
            tx.getStatus(),
            order.getOrderStatus(),
            tx.getAmountClp(),
            null,
            null,
            null,
            null,
            tx.getTransactionDate(),
            "Compra anulada por el usuario en Webpay Plus. No se realizó ningún cargo ni descuento de stock."
        );
    }

    @Transactional
    public OrderResponse submitTransferReceipt(
        UUID orderId,
        TransferReceiptRequest request,
        SecurityUser currentUser,
        String guestOrderCookie
    ) {
        Long tenantId = TenantContext.requireTenantId();
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
        orderOwnershipGuard.assertCanAccessOrder(order, currentUser, guestOrderCookie);

        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada."));

        if (tx.getPaymentMethod() != PaymentMethod.BANK_TRANSFER) {
            throw new BusinessValidationException("Este pedido no corresponde a transferencia bancaria.");
        }

        tx.setTransferReceiptUrl(inputSanitizer.sanitizeSafeUrlOrReference(request.transferReceiptUrl()));
        tx.setStatus(PaymentStatus.AWAITING_VERIFICATION);
        paymentTransactionRepository.save(tx);

        return dtoMapper.toOrderResponse(order);
    }

    @Transactional
    public OrderResponse uploadTransferReceiptFile(
        UUID orderId,
        MultipartFile file,
        SecurityUser currentUser,
        String guestOrderCookie
    ) {
        Long tenantId = TenantContext.requireTenantId();
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
        orderOwnershipGuard.assertCanAccessOrder(order, currentUser, guestOrderCookie);

        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada."));

        if (tx.getPaymentMethod() != PaymentMethod.BANK_TRANSFER) {
            throw new BusinessValidationException("Este pedido no corresponde a transferencia bancaria.");
        }

        StoredReceipt stored = receiptStorageService.storeReceipt(file);
        tx.setTransferReceiptUrl(stored.storedFileName());
        tx.setStatus(PaymentStatus.AWAITING_VERIFICATION);
        paymentTransactionRepository.save(tx);

        return dtoMapper.toOrderResponse(order);
    }

    @Transactional(readOnly = true)
    public LoadedReceipt downloadTransferReceiptFile(
        UUID orderId,
        SecurityUser currentUser,
        String guestOrderCookie
    ) {
        Long tenantId = TenantContext.requireTenantId();
        Order order = orderRepository.findDetailedByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
        orderOwnershipGuard.assertCanAccessOrder(order, currentUser, guestOrderCookie);

        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada."));

        return receiptStorageService.loadReceipt(tx.getTransferReceiptUrl());
    }

    @Transactional
    public WalletInitResponse initDigitalWallet(
        WalletInitRequest request,
        SecurityUser currentUser,
        String guestOrderCookie
    ) {
        Long tenantId = TenantContext.requireTenantId();
        Order order = orderRepository.findDetailedByIdAndTenantId(request.orderId(), tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
        orderOwnershipGuard.assertCanAccessOrder(order, currentUser, guestOrderCookie);

        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(order.getId())
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada."));

        if (tx.getPaymentMethod() != PaymentMethod.DIGITAL_WALLET) {
            throw new BusinessValidationException("Este pedido no fue creado con Billetera Digital.");
        }

        String provider = inputSanitizer.sanitizePlainText(request.walletProvider()).toUpperCase();
        tx.setWalletProvider(provider);
        String reference = "WALLET-" + order.getOrderNumber();
        tx.setWebpayToken(reference);
        paymentTransactionRepository.save(tx);

        return new WalletInitResponse(
            order.getId(),
            order.getOrderNumber(),
            tx.getWalletProvider(),
            tx.getAmountClp(),
            tx.getPaymentMethod(),
            reference
        );
    }

    @Transactional(isolation = Isolation.SERIALIZABLE)
    public OrderResponse confirmDigitalWallet(
        WalletConfirmRequest request,
        SecurityUser currentUser,
        String guestOrderCookie
    ) {
        Long tenantId = TenantContext.requireTenantId();
        Order order = orderRepository.findDetailedByIdAndTenantId(request.orderId(), tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado."));
        orderOwnershipGuard.assertCanAccessOrder(order, currentUser, guestOrderCookie);

        PaymentTransaction tx = paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(order.getId())
            .orElseThrow(() -> new ResourceNotFoundException("Transacción no encontrada."));

        if (tx.getPaymentMethod() != PaymentMethod.DIGITAL_WALLET) {
            throw new BusinessValidationException("Este pedido no corresponde a billetera digital.");
        }
        if (tx.getStatus() != PaymentStatus.PENDING) {
            return dtoMapper.toOrderResponse(order);
        }

        tx.setTransactionDate(OffsetDateTime.now(clock));
        if (request.approved()) {
            inventoryService.reserveOrderStock(order);
            tx.setStatus(PaymentStatus.APPROVED);
            tx.setAuthorizationCode("WLT-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
            order.setOrderStatus(OrderStatus.CONFIRMED);
            orderService.createSubscriptionsForOrder(order, order.getUser());
        } else {
            tx.setStatus(PaymentStatus.REJECTED);
            order.setOrderStatus(OrderStatus.CANCELLED);
        }

        paymentTransactionRepository.save(tx);
        Order saved = orderRepository.save(order);
        auditLogService.recordCurrentRequest(
            saved.getTenantId(),
            saved.getCustomerEmail(),
            request.approved() ? "PAYMENT_APPROVED" : "PAYMENT_REJECTED",
            "ORDER",
            saved.getOrderNumber(),
            "Billetera digital (" + tx.getWalletProvider() + "): " + tx.getStatus()
        );
        return dtoMapper.toOrderResponse(saved);
    }

    public BankDetailsResponse getBankDetails() {
        return new BankDetailsResponse(
            storeProperties.bankName(),
            storeProperties.accountType(),
            storeProperties.accountNumber(),
            storeProperties.accountHolder(),
            storeProperties.accountRut(),
            storeProperties.accountEmail()
        );
    }

    private WebpayCredentials resolveWebpayCredentials(Long tenantId) {
        if (tenantId == null) {
            return new WebpayCredentials(
                webpayProperties.commerceCode(),
                webpayProperties.apiKey(),
                webpayProperties.integrationType()
            );
        }

        Tenant tenant = tenantRepository.findById(tenantId).orElse(null);
        if (tenant == null) {
            return new WebpayCredentials(
                webpayProperties.commerceCode(),
                webpayProperties.apiKey(),
                webpayProperties.integrationType()
            );
        }

        String commerceCode = hasText(tenant.getWebpayCommerceCode())
            ? tenant.getWebpayCommerceCode()
            : webpayProperties.commerceCode();
        String apiKey = hasText(tenant.getWebpayApiKey())
            ? tenant.getWebpayApiKey()
            : webpayProperties.apiKey();
        IntegrationType env = hasText(tenant.getWebpayEnv())
            ? (("LIVE".equalsIgnoreCase(tenant.getWebpayEnv())
                    || "PRODUCTION".equalsIgnoreCase(tenant.getWebpayEnv()))
                ? IntegrationType.LIVE
                : IntegrationType.TEST)
            : webpayProperties.integrationType();

        return new WebpayCredentials(commerceCode, apiKey, env);
    }

    private boolean hasText(String s) {
        return s != null && !s.isBlank();
    }

    private OffsetDateTime parseTransbankDate(String rawDate) {
        if (rawDate == null || rawDate.isBlank()) {
            return OffsetDateTime.now(clock);
        }
        try {
            return OffsetDateTime.parse(rawDate);
        } catch (Exception ignored) {
            return OffsetDateTime.now(clock);
        }
    }
}
