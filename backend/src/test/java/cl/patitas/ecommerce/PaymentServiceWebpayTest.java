package cl.patitas.ecommerce;

import cl.patitas.ecommerce.config.ClockConfig;
import cl.patitas.ecommerce.config.StoreProperties;
import cl.patitas.ecommerce.config.WebpayProperties;
import cl.patitas.ecommerce.domain.entity.*;
import cl.patitas.ecommerce.domain.enums.*;
import cl.patitas.ecommerce.dto.PaymentDtos.WebpayCommitRequest;
import cl.patitas.ecommerce.dto.PaymentDtos.WebpayCommitResponse;
import cl.patitas.ecommerce.dto.PaymentDtos.WebpayInitResponse;
import cl.patitas.ecommerce.repository.OrderRepository;
import cl.patitas.ecommerce.repository.PaymentTransactionRepository;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.security.InputSanitizer;
import cl.patitas.ecommerce.security.OrderOwnershipGuard;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.security.TenantContext;
import cl.patitas.ecommerce.service.*;
import cl.patitas.ecommerce.service.WebpayGatewayClient.WebpayCredentials;
import cl.transbank.common.IntegrationType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceWebpayTest {

    @Mock
    private OrderRepository orderRepository;
    @Mock
    private PaymentTransactionRepository paymentTransactionRepository;
    @Mock
    private TenantRepository tenantRepository;
    @Mock
    private WebpayGatewayClient webpayGatewayClient;
    @Mock
    private InventoryService inventoryService;
    @Mock
    private OrderService orderService;
    @Mock
    private ReceiptStorageService receiptStorageService;
    @Mock
    private AuditLogService auditLogService;

    private OrderOwnershipGuard orderOwnershipGuard;
    private PaymentService paymentService;

    @BeforeEach
    void setUp() {
        TenantContext.setTenant(1L, "patitas");
        WebpayProperties webpayProperties = new WebpayProperties(
            "TEST",
            "597055555532",
            "579B532A7440BB0C9079D294D2E7B64D",
            "http://localhost:8080/api/v1/payments/webpay/return"
        );
        StoreProperties storeProperties = new StoreProperties(
            "Patitas", "+56987654321", "Av. Providencia 1840",
            "Banco de Chile", "Cuenta Corriente", "00-123", "Patitas SpA", "77.456.789-2", "pagos@patitascl.cl"
        );
        Clock clock = Clock.fixed(Instant.parse("2026-05-04T15:00:00Z"), ClockConfig.SANTIAGO_ZONE);
        orderOwnershipGuard = new OrderOwnershipGuard();
        paymentService = new PaymentService(
            orderRepository,
            paymentTransactionRepository,
            tenantRepository,
            webpayGatewayClient,
            webpayProperties,
            storeProperties,
            inventoryService,
            orderService,
            orderOwnershipGuard,
            new InputSanitizer(),
            receiptStorageService,
            auditLogService,
            new DtoMapper(),
            clock
        );
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    private Order sampleOrder(UUID orderId, User owner, String guestToken) {
        Product product = new Product();
        product.setTenantId(1L);
        product.setName("Orijen Adulto");
        product.setBrand("Orijen");
        product.setSlug("orijen-adulto");
        product.setDescription("Desc");
        product.setPetType(PetType.DOG);
        product.setLifeStage(LifeStage.ADULT);
        product.setFoodType(FoodType.DRY);
        product.setImageUrl("https://example.com/img.jpg");

        ProductVariant variant = new ProductVariant();
        variant.setId(UUID.randomUUID());
        variant.setWeightKg(new BigDecimal("10.00"));
        variant.setSku("ORI-10");
        variant.setPriceClp(84990);
        variant.setStock(10);
        product.addVariant(variant);

        Order order = new Order();
        order.setId(orderId);
        order.setTenantId(1L);
        order.setOrderNumber("ORD-2026-ABC123");
        order.setUser(owner);
        if (guestToken != null) {
            order.setGuestAccessTokenHash(orderOwnershipGuard.sha256Hex(guestToken));
        }
        order.setCustomerName("Camila");
        order.setCustomerEmail("camila@test.cl");
        order.setCustomerWhatsapp("+56912345678");
        order.setDeliveryType(DeliveryType.DELIVERY);
        order.setScheduledDeliveryDate(LocalDate.of(2026, 5, 6));
        order.setDeliveryTimeWindow("10:00 - 18:00");
        order.setSubtotalClp(84990);
        order.setShippingCostClp(0);
        order.setTotalClp(84990);
        order.setOrderStatus(OrderStatus.CREATED);

        OrderItem item = new OrderItem();
        item.setVariant(variant);
        item.setQuantity(1);
        item.setUnitPriceClp(84990);
        order.addItem(item);

        PaymentTransaction tx = new PaymentTransaction();
        tx.setId(UUID.randomUUID());
        tx.setPaymentMethod(PaymentMethod.WEBPAY_PLUS);
        tx.setStatus(PaymentStatus.PENDING);
        tx.setAmountClp(84990);
        order.addPaymentTransaction(tx);

        return order;
    }

    @Test
    void initWebpayUsesTenantCustomCredentialsWhenConfigured() {
        UUID orderId = UUID.randomUUID();
        User owner = new User();
        owner.setId(UUID.randomUUID());
        owner.setTenantId(1L);
        owner.setEmail("camila@test.cl");
        owner.setPasswordHash("hash");
        owner.setFullName("Camila");
        owner.setRole(Role.ROLE_CUSTOMER);

        Tenant customTenant = new Tenant();
        customTenant.setId(1L);
        customTenant.setSlug("patitas");
        customTenant.setWebpayCommerceCode("597099999999");
        customTenant.setWebpayApiKey("TENANT_SECRET_API_KEY");
        customTenant.setWebpayEnv("LIVE");

        Order order = sampleOrder(orderId, owner, null);
        PaymentTransaction tx = order.getPaymentTransactions().getFirst();

        when(orderRepository.findDetailedByIdAndTenantId(orderId, 1L)).thenReturn(Optional.of(order));
        when(paymentTransactionRepository.findTopByOrderIdOrderByCreatedAtDesc(orderId)).thenReturn(Optional.of(tx));
        when(tenantRepository.findById(1L)).thenReturn(Optional.of(customTenant));
        when(webpayGatewayClient.create(
            eq("ORD-2026-ABC123"),
            anyString(),
            eq(84990),
            anyString(),
            eq(new WebpayCredentials("597099999999", "TENANT_SECRET_API_KEY", IntegrationType.LIVE))
        )).thenReturn(new WebpayGatewayClient.WebpayCreateResult("tok_ws_123", "https://webpay3g.transbank.cl/form"));

        WebpayInitResponse res = paymentService.initWebpay(orderId, new SecurityUser(owner), null);

        assertThat(res.tokenWs()).isEqualTo("tok_ws_123");
        assertThat(res.url()).isEqualTo("https://webpay3g.transbank.cl/form");
        assertThat(tx.getWebpayToken()).isEqualTo("tok_ws_123");
        verify(paymentTransactionRepository).save(tx);
    }

    @Test
    void commitWebpayApprovedConfirmsOrderAndIsIdempotentOnReplay() {
        UUID orderId = UUID.randomUUID();
        Order order = sampleOrder(orderId, null, "guest-secret-token");
        PaymentTransaction tx = order.getPaymentTransactions().getFirst();
        tx.setWebpayToken("tok_ws_ok");

        when(paymentTransactionRepository.findByWebpayTokenForUpdate("tok_ws_ok")).thenReturn(Optional.of(tx));
        when(orderRepository.findDetailedById(orderId)).thenReturn(Optional.of(order));
        when(tenantRepository.findById(1L)).thenReturn(Optional.empty());
        when(webpayGatewayClient.commit(eq("tok_ws_ok"), any(WebpayCredentials.class)))
            .thenReturn(new WebpayGatewayClient.WebpayCommitResult(
                true, "AUTHORIZED", 0, "ORD-2026-ABC123", "sess1", 84990,
                "1213", "VD", 0, "6623", "2026-05-04T15:05:00.000Z"
            ));

        WebpayCommitResponse first = paymentService.commitWebpay(new WebpayCommitRequest("tok_ws_ok", null, null, null));
        assertThat(first.approved()).isTrue();
        assertThat(first.paymentStatus()).isEqualTo(PaymentStatus.APPROVED);
        assertThat(first.orderStatus()).isEqualTo(OrderStatus.CONFIRMED);
        verify(inventoryService, times(1)).reserveOrderStock(order);

        WebpayCommitResponse replay = paymentService.commitWebpay(new WebpayCommitRequest("tok_ws_ok", null, null, null));
        assertThat(replay.approved()).isTrue();
        verify(webpayGatewayClient, times(1)).commit(eq("tok_ws_ok"), any(WebpayCredentials.class));
        verify(inventoryService, times(1)).reserveOrderStock(order);
    }

    @Test
    void commitWebpayRejectsAmountMismatchWithoutReservingStock() {
        UUID orderId = UUID.randomUUID();
        Order order = sampleOrder(orderId, null, "guest-secret-token");
        PaymentTransaction tx = order.getPaymentTransactions().getFirst();
        tx.setWebpayToken("tok_ws_tampered_amount");

        when(paymentTransactionRepository.findByWebpayTokenForUpdate("tok_ws_tampered_amount")).thenReturn(Optional.of(tx));
        when(orderRepository.findDetailedById(orderId)).thenReturn(Optional.of(order));
        when(tenantRepository.findById(1L)).thenReturn(Optional.empty());
        when(webpayGatewayClient.commit(eq("tok_ws_tampered_amount"), any(WebpayCredentials.class)))
            .thenReturn(new WebpayGatewayClient.WebpayCommitResult(
                true, "AUTHORIZED", 0, "ORD-2026-ABC123", "sess1", 1000,
                "1213", "VD", 0, "6623", "2026-05-04T15:05:00.000Z"
            ));

        WebpayCommitResponse res = paymentService.commitWebpay(new WebpayCommitRequest("tok_ws_tampered_amount", null, null, null));

        assertThat(res.approved()).isFalse();
        assertThat(res.paymentStatus()).isEqualTo(PaymentStatus.REJECTED);
        assertThat(res.orderStatus()).isEqualTo(OrderStatus.CANCELLED);
        verify(inventoryService, never()).reserveOrderStock(any());
    }

    @Test
    void commitWebpayRejectedDoesNotReserveStock() {
        UUID orderId = UUID.randomUUID();
        Order order = sampleOrder(orderId, null, "guest-secret-token");
        PaymentTransaction tx = order.getPaymentTransactions().getFirst();
        tx.setWebpayToken("tok_ws_fail");

        when(paymentTransactionRepository.findByWebpayTokenForUpdate("tok_ws_fail")).thenReturn(Optional.of(tx));
        when(orderRepository.findDetailedById(orderId)).thenReturn(Optional.of(order));
        when(tenantRepository.findById(1L)).thenReturn(Optional.empty());
        when(webpayGatewayClient.commit(eq("tok_ws_fail"), any(WebpayCredentials.class)))
            .thenReturn(new WebpayGatewayClient.WebpayCommitResult(
                false, "FAILED", -1, "ORD-2026-ABC123", "sess1", 84990,
                null, "VN", 0, "6623", "2026-05-04T15:05:00.000Z"
            ));

        WebpayCommitResponse res = paymentService.commitWebpay(new WebpayCommitRequest("tok_ws_fail", null, null, null));

        assertThat(res.approved()).isFalse();
        assertThat(res.paymentStatus()).isEqualTo(PaymentStatus.REJECTED);
        assertThat(res.orderStatus()).isEqualTo(OrderStatus.CANCELLED);
        verify(inventoryService, never()).reserveOrderStock(any());
    }

    @Test
    void commitWebpayAbortedWithTbkTokenMarksRejectedWithoutStockChange() {
        UUID orderId = UUID.randomUUID();
        Order order = sampleOrder(orderId, null, "guest-secret-token");
        PaymentTransaction tx = order.getPaymentTransactions().getFirst();
        tx.setWebpayToken("tok_aborted");

        when(paymentTransactionRepository.findByWebpayTokenForUpdate("tok_aborted")).thenReturn(Optional.of(tx));

        WebpayCommitResponse res = paymentService.commitWebpay(
            new WebpayCommitRequest(null, "tok_aborted", "ORD-2026-ABC123", "sess1")
        );

        assertThat(res.approved()).isFalse();
        assertThat(res.paymentStatus()).isEqualTo(PaymentStatus.REJECTED);
        assertThat(res.orderStatus()).isEqualTo(OrderStatus.CANCELLED);
        verify(webpayGatewayClient, never()).commit(any(), any());
        verify(inventoryService, never()).reserveOrderStock(any());
    }
}
