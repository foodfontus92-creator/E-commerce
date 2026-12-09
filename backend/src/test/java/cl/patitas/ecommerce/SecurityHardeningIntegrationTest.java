package cl.patitas.ecommerce;

import cl.patitas.ecommerce.config.ClockConfig;
import cl.patitas.ecommerce.domain.entity.*;
import cl.patitas.ecommerce.domain.enums.*;
import cl.patitas.ecommerce.repository.*;
import cl.patitas.ecommerce.security.AuthCookieService;
import cl.patitas.ecommerce.security.RateLimitingFilter;
import cl.patitas.ecommerce.security.TokenBlacklistService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityHardeningIntegrationTest {

    @TestConfiguration
    static class FixedClockConfig {
        @Bean
        @Primary
        Clock securityTestClock() {
            return Clock.fixed(
                LocalDateTime.of(2026, 5, 4, 10, 0).atZone(ClockConfig.SANTIAGO_ZONE).toInstant(),
                ClockConfig.SANTIAGO_ZONE
            );
        }
    }

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ProductRepository productRepository;
    @Autowired
    private ProductVariantRepository productVariantRepository;
    @Autowired
    private OrderRepository orderRepository;
    @Autowired
    private SubscriptionRepository subscriptionRepository;
    @Autowired
    private TenantRepository tenantRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private RateLimitingFilter rateLimitingFilter;
    @Autowired
    private TokenBlacklistService tokenBlacklistService;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private CouponRepository couponRepository;
    @Autowired
    private AuditLogRepository auditLogRepository;
    @Autowired
    private StoreDriverRepository storeDriverRepository;
    @Autowired
    private CashClosureRepository cashClosureRepository;

    private Long patitasTenantId;
    private User customerA;
    private User customerB;
    private User adminUser;
    private UUID productId;
    private UUID variantId;
    private UUID subscriptionAId;

    @BeforeEach
    void setUp() {
        rateLimitingFilter.clearBuckets();
        tokenBlacklistService.clear();
        auditLogRepository.deleteAll();
        cashClosureRepository.deleteAll();
        storeDriverRepository.deleteAll();
        couponRepository.deleteAll();
        subscriptionRepository.deleteAll();
        orderRepository.deleteAll();
        productRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        Tenant patitas = tenantRepository.findBySlugIgnoreCase("patitas").orElseGet(() -> {
            Tenant t = new Tenant();
            t.setSlug("patitas");
            t.setName("Patitas Pet Shop");
            t.setActive(true);
            return tenantRepository.save(t);
        });
        patitasTenantId = patitas.getId();
        patitas.setWebpayEnv("TEST");
        patitas.setWebpayCommerceCode(null);
        patitas.setDeliveryDaysLabel(null);
        patitas.setDeliveryDaysOfWeek(null);
        patitas.setBankTransferInfo(null);
        tenantRepository.save(patitas);

        customerA = saveUser("Cliente A", "a@test.cl", "ClienteStrong2026!", Role.ROLE_CUSTOMER);
        customerB = saveUser("Cliente B", "b@test.cl", "ClienteStrong2026!", Role.ROLE_CUSTOMER);
        adminUser = saveUser("Admin Sec", "adminsec@test.cl", "AdminStrong2026!", Role.ROLE_ADMIN);

        Product product = new Product();
        product.setTenantId(patitasTenantId);
        product.setName("Orijen Adulto");
        product.setSlug("orijen-sec-test");
        product.setDescription("Alimento natural para perro adulto.");
        product.setPetType(PetType.DOG);
        product.setLifeStage(LifeStage.ADULT);
        product.setFoodType(FoodType.DRY);
        product.setBrand("Orijen");
        product.setImageUrl("https://images.unsplash.com/photo-1589924691995-400dc9ecc119");
        product.setActive(true);

        ProductVariant variant = new ProductVariant();
        variant.setWeightKg(new BigDecimal("10.00"));
        variant.setSku("ORI-SEC-10");
        variant.setPriceClp(80000);
        variant.setSubscriptionDiscountPercent(15);
        variant.setStock(20);
        product.addVariant(variant);

        Product saved = productRepository.save(product);
        productId = saved.getId();
        variantId = saved.getVariants().getFirst().getId();

        Subscription subA = new Subscription();
        subA.setTenantId(patitasTenantId);
        subA.setUser(customerA);
        subA.setVariant(saved.getVariants().getFirst());
        subA.setFrequencyDays(30);
        subA.setPreferredDeliveryDay(DeliveryDay.MONDAY);
        subA.setNextBillingDate(LocalDate.of(2026, 6, 4));
        subA.setActive(true);
        subscriptionAId = subscriptionRepository.save(subA).getId();
    }

    private User saveUser(String name, String email, String rawPass, Role role) {
        User u = new User();
        u.setTenantId(patitasTenantId);
        u.setFullName(name);
        u.setEmail(email);
        u.setPasswordHash(passwordEncoder.encode(rawPass));
        u.setPhoneWhatsapp("+56911112222");
        u.setRole(role);
        return userRepository.save(u);
    }

    private Cookie[] loginCookies(String email, String password) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"%s\",\"password\":\"%s\"}".formatted(email, password)))
            .andExpect(status().isOk())
            .andReturn();

        Cookie access = result.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);
        Cookie refresh = result.getResponse().getCookie(AuthCookieService.REFRESH_COOKIE_NAME);
        return new Cookie[]{access, refresh};
    }

    @Test
    void setsHttpOnlyStrictCookiesRotatesRefreshAndRevokesOnLogout() throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"a@test.cl\",\"password\":\"ClienteStrong2026!\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").doesNotExist())
            .andExpect(jsonPath("$.user.email").value("a@test.cl"))
            .andReturn();

        List<String> setCookies = loginResult.getResponse().getHeaders(HttpHeaders.SET_COOKIE);
        assertThat(setCookies).anyMatch(c -> c.contains("patitas_access_token=") && c.contains("HttpOnly") && c.contains("Secure") && c.contains("SameSite=Strict"));
        assertThat(setCookies).anyMatch(c -> c.contains("patitas_refresh_token=") && c.contains("HttpOnly") && c.contains("Secure") && c.contains("SameSite=Strict"));

        Cookie accessCookie = loginResult.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);
        Cookie refreshCookie = loginResult.getResponse().getCookie(AuthCookieService.REFRESH_COOKIE_NAME);

        // Acceso autenticado con cookie HttpOnly
        mockMvc.perform(get("/api/v1/auth/me").cookie(accessCookie))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.email").value("a@test.cl"));

        // Rotación de refresh token
        MvcResult refreshRes = mockMvc.perform(post("/api/v1/auth/refresh").cookie(refreshCookie))
            .andExpect(status().isOk())
            .andReturn();
        Cookie rotatedRefresh = refreshRes.getResponse().getCookie(AuthCookieService.REFRESH_COOKIE_NAME);
        assertThat(rotatedRefresh.getValue()).isNotEqualTo(refreshCookie.getValue());

        // Replay del refresh token anterior queda bloqueado (401)
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(refreshCookie))
            .andExpect(status().isUnauthorized());

        // Logout revoca el access token en blacklist
        Cookie rotatedAccess = refreshRes.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);
        mockMvc.perform(post("/api/v1/auth/logout").cookie(rotatedAccess, rotatedRefresh))
            .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/v1/auth/me").cookie(rotatedAccess))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void enforcesStrongPasswordPolicyOnRegistration() throws Exception {
        String weakPayload = """
            {
              "fullName": "Usuario Debil",
              "email": "weak@test.cl",
              "password": "weak",
              "phoneWhatsapp": "+56912345678"
            }
            """;

        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(weakPayload))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.fieldErrors.password").exists());
    }

    @Test
    void rateLimitsLoginAfterFiveFailedAttempts() throws Exception {
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/v1/auth/login")
                    .header("X-Forwarded-For", "203.0.113.50")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"a@test.cl\",\"password\":\"WrongPass123!\"}"))
                .andExpect(status().isUnauthorized());
        }

        // Sexto intento dentro del minuto es bloqueado con 429 Too Many Requests
        mockMvc.perform(post("/api/v1/auth/login")
                .header("X-Forwarded-For", "203.0.113.50")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"a@test.cl\",\"password\":\"ClienteStrong2026!\"}"))
            .andExpect(status().isTooManyRequests())
            .andExpect(header().exists(HttpHeaders.RETRY_AFTER));
    }

    @Test
    void blocksIdorOnOrdersPaymentsAndSubscriptions() throws Exception {
        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie[] cookiesB = loginCookies("b@test.cl", "ClienteStrong2026!");

        // Cliente A crea pedido
        String orderBody = """
            {
              "customerName": "Cliente A",
              "customerEmail": "a@test.cl",
              "customerWhatsapp": "+56911112222",
              "deliveryType": "DELIVERY",
              "shippingAddress": "Av. Italia 123",
              "commune": "Providencia",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "WEBPAY_PLUS",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        MvcResult created = mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(orderBody))
            .andExpect(status().isCreated())
            .andReturn();

        JsonNode json = objectMapper.readTree(created.getResponse().getContentAsString());
        String orderNumber = json.get("orderNumber").asText();
        String orderId = json.get("id").asText();

        // Cliente B intenta leer orden de Cliente A -> 403 Forbidden
        mockMvc.perform(get("/api/v1/orders/" + orderNumber).cookie(cookiesB))
            .andExpect(status().isForbidden());

        // Cliente B intenta iniciar pago Webpay en orden de Cliente A -> 403 Forbidden
        mockMvc.perform(post("/api/v1/payments/webpay/init")
                .cookie(cookiesB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderId\":\"%s\"}".formatted(orderId)))
            .andExpect(status().isForbidden());

        // Anónimo intenta leer orden de Cliente A sin cookie -> 403 Forbidden
        mockMvc.perform(get("/api/v1/orders/" + orderNumber))
            .andExpect(status().isForbidden());

        // Cliente B intenta modificar suscripción de Cliente A -> 403 Forbidden
        mockMvc.perform(patch("/api/v1/subscriptions/" + subscriptionAId)
                .cookie(cookiesB)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"active\":false}"))
            .andExpect(status().isForbidden());

        // Cliente A intenta acceder a endpoint /admin -> 403 Forbidden
        mockMvc.perform(get("/api/v1/admin/orders").cookie(cookiesA))
            .andExpect(status().isForbidden());
    }

    @Test
    void rejectsTamperedPricingFieldsAndSanitizesXssPayloads() throws Exception {
        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie[] cookiesB = loginCookies("b@test.cl", "ClienteStrong2026!");

        // 0. Comprador anónimo sin sesión es bloqueado con 401 Unauthorized
        String anonBody = """
            {
              "customerName": "Visitante",
              "customerEmail": "anon@test.cl",
              "customerWhatsapp": "+56912345678",
              "deliveryType": "STORE_PICKUP",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "CASH_ON_DELIVERY",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        mockMvc.perform(post("/api/v1/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content(anonBody))
            .andExpect(status().isUnauthorized());

        // 1. Intento de manipular precio enviando unitPriceClp/totalClp en JSON -> rechazado por fail-on-unknown-properties
        String tamperedBody = """
            {
              "customerName": "Hacker",
              "customerEmail": "hacker@test.cl",
              "customerWhatsapp": "+56912345678",
              "deliveryType": "STORE_PICKUP",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "CASH_ON_DELIVERY",
              "totalClp": 1,
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(tamperedBody))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message", not(containsString("UnrecognizedPropertyException"))));

        // 2. Payload con <script> en nombre y dirección -> sanitizado por OWASP HTML Sanitizer
        String xssOrderBody = """
            {
              "customerName": "Ana <script>alert('xss')</script>Torres",
              "customerEmail": "ana@test.cl",
              "customerWhatsapp": "+56912345678",
              "deliveryType": "DELIVERY",
              "shippingAddress": "<img src=x onerror=alert(1)>Los Leones 400",
              "commune": "<b>Providencia</b>",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "CASH_ON_DELIVERY",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": true }
              ]
            }
            """.formatted(variantId);

        MvcResult res = mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(xssOrderBody))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.totalClp").value(68000)) // 80000 - 15% = 68000 (> 45000 => envío $0)
            .andReturn();

        JsonNode created = objectMapper.readTree(res.getResponse().getContentAsString());
        assertThat(created.get("customerName").asText()).doesNotContain("<script>").contains("Ana").contains("Torres");
        assertThat(created.get("shippingAddress").asText()).doesNotContain("<img").contains("Los Leones 400");
        assertThat(created.get("commune").asText()).isEqualTo("Providencia");

        // 3. Cliente dueño A sí puede consultar su orden; Cliente B u anónimo reciben 403
        String orderNumber = created.get("orderNumber").asText();

        mockMvc.perform(get("/api/v1/orders/" + orderNumber).cookie(cookiesA))
            .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/orders/" + orderNumber).cookie(cookiesB))
            .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/orders/" + orderNumber))
            .andExpect(status().isForbidden());
    }

    @Test
    void returnsSecurityHeadersOnResponses() throws Exception {
        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");

        mockMvc.perform(get("/api/v1/products"))
            .andExpect(status().isOk())
            .andExpect(header().string("X-Frame-Options", "DENY"))
            .andExpect(header().string("X-Content-Type-Options", "nosniff"))
            .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
            .andExpect(header().string("Strict-Transport-Security", containsString("max-age=31536000")))
            .andExpect(header().string("Content-Security-Policy", containsString("webpay3gint.transbank.cl")));

        // Admin sí accede a endpoint protegido
        mockMvc.perform(get("/api/v1/admin/orders").cookie(adminCookies))
            .andExpect(status().isOk());
    }

    @Test
    void blocksCrossTenantAccessAndDisabledUser() throws Exception {
        Tenant tenantB = tenantRepository.findBySlugIgnoreCase("tienda-b").orElseGet(() -> {
            Tenant t = new Tenant();
            t.setSlug("tienda-b");
            t.setName("Tienda B");
            t.setActive(true);
            return tenantRepository.save(t);
        });
        assertThat(tenantB.getId()).isNotEqualTo(patitasTenantId);

        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");

        // Sesión de patitas usada contra tienda-b -> 403 Forbidden + audit log
        mockMvc.perform(get("/api/v1/orders/my-orders")
                .header("X-Tenant-Slug", "tienda-b")
                .cookie(cookiesA))
            .andExpect(status().isForbidden());

        assertThat(auditLogRepository.findTop100ByActionOrderByTimestampDesc("CROSS_TENANT_BLOCKED"))
            .isNotEmpty();

        // Deshabilitar usuario en BD corta acceso con su cookie activa (401)
        customerA.setEnabled(false);
        userRepository.save(customerA);

        mockMvc.perform(get("/api/v1/auth/me").cookie(cookiesA))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void enforcesServerSidePricingAndCouponCalculation() throws Exception {
        Coupon coupon = new Coupon();
        coupon.setTenantId(patitasTenantId);
        coupon.setCode("BIENVENIDA10");
        coupon.setDescription("10% de descuento");
        coupon.setDiscountType(CouponDiscountType.PERCENTAGE);
        coupon.setDiscountValue(10);
        coupon.setMinOrderClp(10000);
        coupon.setMaxUses(5);
        coupon.setCurrentUses(0);
        coupon.setActive(true);
        coupon = couponRepository.save(coupon);

        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");

        mockMvc.perform(post("/api/v1/coupons/validate")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"bienvenida10\",\"subtotalClp\":80000}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.valid").value(true))
            .andExpect(jsonPath("$.discountClp").value(8000));

        // Intento de enviar discountClp manipulado en JSON -> 400 Bad Request
        String tamperedBody = """
            {
              "customerName": "Cliente A",
              "customerEmail": "a@test.cl",
              "customerWhatsapp": "+56911112222",
              "deliveryType": "STORE_PICKUP",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "CASH_ON_DELIVERY",
              "discountClp": 79999,
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(tamperedBody))
            .andExpect(status().isBadRequest());

        // Compra legítima con cupón real recalculado en servidor (80.000 - 10% = 72.000)
        String validOrderBody = """
            {
              "customerName": "Cliente A",
              "customerEmail": "a@test.cl",
              "customerWhatsapp": "+56911112222",
              "deliveryType": "DELIVERY",
              "shippingAddress": "Av. Providencia 1000",
              "commune": "Providencia",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "CASH_ON_DELIVERY",
              "couponCode": "BIENVENIDA10",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(validOrderBody))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.subtotalClp").value(80000))
            .andExpect(jsonPath("$.couponCode").value("BIENVENIDA10"))
            .andExpect(jsonPath("$.discountClp").value(8000))
            .andExpect(jsonPath("$.shippingCostClp").value(0))
            .andExpect(jsonPath("$.totalClp").value(72000));

        Coupon reloaded = couponRepository.findById(coupon.getId()).orElseThrow();
        assertThat(reloaded.getCurrentUses()).isEqualTo(1);
    }

    @Test
    void blocksCancellationOfPaidOrPreparingOrders() throws Exception {
        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");

        String transferOrderBody = """
            {
              "customerName": "Cliente A",
              "customerEmail": "a@test.cl",
              "customerWhatsapp": "+56911112222",
              "deliveryType": "STORE_PICKUP",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "BANK_TRANSFER",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        MvcResult created = mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(transferOrderBody))
            .andExpect(status().isCreated())
            .andReturn();

        String orderId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText();

        // Aprobar transferencia -> pago APPROVED
        mockMvc.perform(post("/api/v1/admin/orders/" + orderId + "/approve-transfer")
                .cookie(adminCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.payment.status").value("APPROVED"));

        // Intentar cancelar orden pagada -> bloqueado con 400 + audit log
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/status")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderStatus\":\"CANCELLED\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message", containsString("No se puede cancelar")));

        assertThat(auditLogRepository.findTop100ByActionOrderByTimestampDesc("ORDER_CANCEL_BLOCKED"))
            .isNotEmpty();
    }

    @Test
    void restrictsOperatorToDeliveryAndDispatchRoutesOnly() throws Exception {
        saveUser("Operador Sec", "operator@test.cl", "OperatorStrong2026!", Role.ROLE_OPERATOR);

        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie[] operatorCookies = loginCookies("operator@test.cl", "OperatorStrong2026!");

        String orderBody = """
            {
              "customerName": "Cliente A",
              "customerEmail": "a@test.cl",
              "customerWhatsapp": "+56911112222",
              "deliveryType": "DELIVERY",
              "shippingAddress": "Av. Italia 123",
              "commune": "Providencia",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "CASH_ON_DELIVERY",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        MvcResult created = mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(orderBody))
            .andExpect(status().isCreated())
            .andReturn();

        String orderId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText();

        // Permitido para ROLE_OPERATOR
        mockMvc.perform(get("/api/v1/admin/orders").cookie(operatorCookies))
            .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/admin/dispatch-routes").cookie(operatorCookies))
            .andExpect(status().isOk());
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/delivery")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryStatus\":\"PREPARING\",\"driverName\":\"Pedro\",\"driverPhone\":\"+56922223333\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.deliveryStatus").value("PREPARING"));

        // Bloqueado para ROLE_OPERATOR -> 403 Forbidden
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/status")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderStatus\":\"CANCELLED\"}"))
            .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/products")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}"))
            .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/admin/variants/" + variantId)
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"weightKg\":10,\"sku\":\"ORI-SEC-10\",\"priceClp\":1000,\"subscriptionDiscountPercent\":0,\"stock\":10}"))
            .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/categories")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Cat\",\"active\":true}"))
            .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/coupons")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\":\"HACK\",\"discountType\":\"PERCENTAGE\",\"discountValue\":50,\"minOrderClp\":0,\"active\":true}"))
            .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/admin/users")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fullName\":\"X\",\"email\":\"x@test.cl\",\"password\":\"StrongPass2026!\",\"phoneWhatsapp\":\"+56911112222\",\"role\":\"ROLE_ADMIN\"}"))
            .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/admin/orders/summary").cookie(operatorCookies))
            .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/admin/products/" + productId + "/active")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"active\":false}"))
            .andExpect(status().isForbidden());

        // Operador tampoco puede realizar compras como cliente -> 403 Forbidden
        mockMvc.perform(post("/api/v1/orders")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content(orderBody))
            .andExpect(status().isForbidden());

        // Admin sí accede a resumen de órdenes y toggle de estado de producto
        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");
        mockMvc.perform(get("/api/v1/admin/orders/summary").cookie(adminCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalOrders").value(1));

        mockMvc.perform(patch("/api/v1/admin/products/" + productId + "/active")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"active\":false}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void validatesCartPricesStockAndCouponsServerSide() throws Exception {
        Coupon coupon = new Coupon();
        coupon.setTenantId(patitasTenantId);
        coupon.setCode("VAL10");
        coupon.setDescription("10% test");
        coupon.setDiscountType(CouponDiscountType.PERCENTAGE);
        coupon.setDiscountValue(10);
        coupon.setMinOrderClp(1000);
        coupon.setActive(true);
        couponRepository.save(coupon);

        // 1. Validación válida con cupón real
        mockMvc.perform(post("/api/v1/orders/cart/validate")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "deliveryType": "DELIVERY",
                      "couponCode": "val10",
                      "items": [
                        { "variantId": "%s", "quantity": 1, "isSubscription": false }
                      ]
                    }
                    """.formatted(variantId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.valid").value(true))
            .andExpect(jsonPath("$.subtotalClp").value(80000))
            .andExpect(jsonPath("$.discountClp").value(8000))
            .andExpect(jsonPath("$.shippingCostClp").value(0))
            .andExpect(jsonPath("$.totalClp").value(72000))
            .andExpect(jsonPath("$.couponValid").value(true));

        // 2. Exceso de stock -> valid=false
        mockMvc.perform(post("/api/v1/orders/cart/validate")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "deliveryType": "STORE_PICKUP",
                      "items": [
                        { "variantId": "%s", "quantity": 50, "isSubscription": false }
                      ]
                    }
                    """.formatted(variantId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.valid").value(false))
            .andExpect(jsonPath("$.items[0].available").value(false));

        // 3. Aislamiento cross-tenant en validación de carrito
        tenantRepository.findBySlugIgnoreCase("otra-tienda-cart").orElseGet(() -> {
            Tenant t = new Tenant();
            t.setSlug("otra-tienda-cart");
            t.setName("Otra Tienda");
            t.setActive(true);
            return tenantRepository.save(t);
        });

        mockMvc.perform(post("/api/v1/orders/cart/validate")
                .header("X-Tenant-Slug", "otra-tienda-cart")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "deliveryType": "STORE_PICKUP",
                      "items": [
                        { "variantId": "%s", "quantity": 1, "isSubscription": false }
                      ]
                    }
                    """.formatted(variantId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.valid").value(false))
            .andExpect(jsonPath("$.items[0].available").value(false));
    }

    @Test
    void revokesExistingJwtTokensAfterPasswordChange() throws Exception {
        Cookie[] initialCookies = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie oldAccess = initialCookies[0];
        Cookie oldRefresh = initialCookies[1];

        MvcResult changed = mockMvc.perform(patch("/api/v1/auth/password")
                .cookie(oldAccess)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"ClienteStrong2026!\",\"newPassword\":\"NewClienteStrong2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();

        Cookie rotatedAccess = changed.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);
        assertThat(rotatedAccess).isNotNull();

        // Tokens antiguos quedan revocados inmediatamente (401)
        mockMvc.perform(get("/api/v1/auth/me").cookie(oldAccess))
            .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/auth/refresh").cookie(oldRefresh))
            .andExpect(status().isUnauthorized());

        // Nueva sesión sigue activa (200) y auditoría registrada
        mockMvc.perform(get("/api/v1/auth/me").cookie(rotatedAccess))
            .andExpect(status().isOk());
        assertThat(auditLogRepository.findTop100ByActionOrderByTimestampDesc("PASSWORD_CHANGED"))
            .isNotEmpty();
    }

    @Test
    void locksOutIpForFifteenMinutesAfterTenFailedLoginsAndRateLimitsPasswordChange() throws Exception {
        String attackerIp = "198.51.100.77";
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/v1/auth/login")
                    .header("X-Forwarded-For", attackerIp)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"a@test.cl\",\"password\":\"WrongPass123!\"}"))
                .andExpect(status().isUnauthorized());
        }

        mockMvc.perform(post("/api/v1/auth/login")
                .header("X-Forwarded-For", attackerIp)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"a@test.cl\",\"password\":\"WrongPass123!\"}"))
            .andExpect(status().isTooManyRequests());

        // Simular ventana siguiente hasta completar 10 fallos consecutivos -> bloqueo de 15 minutos
        rateLimitingFilter.clearMinuteWindowsOnly();
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/v1/auth/login")
                    .header("X-Forwarded-For", attackerIp)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"a@test.cl\",\"password\":\"WrongPass123!\"}"))
                .andExpect(status().isUnauthorized());
        }

        rateLimitingFilter.clearMinuteWindowsOnly();
        MvcResult lockedRes = mockMvc.perform(post("/api/v1/auth/login")
                .header("X-Forwarded-For", attackerIp)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"a@test.cl\",\"password\":\"ClienteStrong2026!\"}"))
            .andExpect(status().isTooManyRequests())
            .andReturn();

        long retryAfter = Long.parseLong(lockedRes.getResponse().getHeader(HttpHeaders.RETRY_AFTER));
        assertThat(retryAfter).isGreaterThanOrEqualTo(800L);
        assertThat(auditLogRepository.findTop100ByActionOrderByTimestampDesc("LOGIN_LOCKED"))
            .isNotEmpty();

        // Rate limiting en PATCH /api/v1/auth/password (máximo 5 intentos por minuto)
        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");
        String pwIp = "198.51.100.88";
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(patch("/api/v1/auth/password")
                    .header("X-Forwarded-For", pwIp)
                    .cookie(cookiesA)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"currentPassword\":\"IncorrectCurrent!1\",\"newPassword\":\"AnotherStrong2026!\"}"))
                .andExpect(status().isBadRequest());
        }
        mockMvc.perform(patch("/api/v1/auth/password")
                .header("X-Forwarded-For", pwIp)
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"IncorrectCurrent!1\",\"newPassword\":\"AnotherStrong2026!\"}"))
            .andExpect(status().isTooManyRequests());
    }

    @Test
    void confirmsDriverDeliverySettlesCodPaymentAndEnforcesTenantIsolation() throws Exception {
        tenantRepository.findBySlugIgnoreCase("tienda-b").orElseGet(() -> {
            Tenant t = new Tenant();
            t.setSlug("tienda-b");
            t.setName("Tienda B");
            t.setActive(true);
            return tenantRepository.save(t);
        });

        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");

        String codOrderBody = """
            {
              "customerName": "Cliente A",
              "customerEmail": "a@test.cl",
              "customerWhatsapp": "+56911112222",
              "deliveryType": "DELIVERY",
              "shippingAddress": "Av. Valparaíso 540",
              "commune": "Villa Alemana",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "CASH_ON_DELIVERY",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        MvcResult created = mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content(codOrderBody))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.deliveryToken").isNotEmpty())
            .andReturn();

        JsonNode createdJson = objectMapper.readTree(created.getResponse().getContentAsString());
        String orderId = createdJson.get("id").asText();
        String deliveryToken = createdJson.get("deliveryToken").asText();

        // Repartidor consulta enlace público por token en su tienda
        mockMvc.perform(get("/api/v1/delivery/" + deliveryToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.commune").value("Villa Alemana"))
            .andExpect(jsonPath("$.amountToCollectClp").value(80000))
            .andExpect(jsonPath("$.paymentStatus").value("PENDING"));

        // Aislamiento cross-tenant: mismo token en otra tienda -> 404
        mockMvc.perform(get("/api/v1/delivery/" + deliveryToken)
                .header("X-Tenant-Slug", "tienda-b"))
            .andExpect(status().isNotFound());

        // Repartidor NO puede confirmar entrega si el pedido aún no tiene repartidor asignado -> 400 Bad Request
        mockMvc.perform(post("/api/v1/delivery/" + deliveryToken + "/confirm")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"confirmedBy\":\"Carlos Reparto\"}"))
            .andExpect(status().isBadRequest());

        // No se puede pasar a En Ruta sin asignar repartidor (nombre y WhatsApp) -> 400 Bad Request
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/delivery")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryStatus\":\"OUT_FOR_DELIVERY\"}"))
            .andExpect(status().isBadRequest());

        // Asignar repartidor válido y pasar a En Ruta -> 200 OK
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/delivery")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryStatus\":\"OUT_FOR_DELIVERY\",\"driverName\":\"Carlos Reparto\",\"driverPhone\":\"+56955556666\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.deliveryStatus").value("OUT_FOR_DELIVERY"));

        // Progresión estricta hacia adelante: no se puede retroceder de OUT_FOR_DELIVERY a PREPARING -> 400
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/delivery")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryStatus\":\"PREPARING\",\"driverName\":\"Carlos Reparto\",\"driverPhone\":\"+56955556666\"}"))
            .andExpect(status().isBadRequest());

        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/status")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderStatus\":\"PREPARING\"}"))
            .andExpect(status().isBadRequest());

        // Entrega exclusiva del repartidor en pedidos DELIVERY: /admin no puede marcar DELIVERED directo -> 400
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/delivery")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryStatus\":\"DELIVERED\",\"driverName\":\"Carlos Reparto\",\"driverPhone\":\"+56955556666\"}"))
            .andExpect(status().isBadRequest());

        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/status")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderStatus\":\"DELIVERED\"}"))
            .andExpect(status().isBadRequest());

        // Repartidor confirma entrega al cliente -> DELIVERED, pero COD mantiene paymentStatus PENDING por rendir en caja
        mockMvc.perform(post("/api/v1/delivery/" + deliveryToken + "/confirm")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"confirmedBy\":\"Carlos Reparto\",\"notes\":\"Entregado en conserjería\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.deliveryStatus").value("DELIVERED"))
            .andExpect(jsonPath("$.orderStatus").value("DELIVERED"))
            .andExpect(jsonPath("$.paymentStatus").value("PENDING"))
            .andExpect(jsonPath("$.amountToCollectClp").value(80000))
            .andExpect(jsonPath("$.deliveryConfirmedBy").value("Carlos Reparto"));

        assertThat(auditLogRepository.findTop100ByActionOrderByTimestampDesc("DELIVERY_CONFIRMED_PENDING_CASH_SETTLEMENT"))
            .isNotEmpty();

        // Inmutabilidad post-entrega: no se puede retroceder a PREPARING ni modificar despacho ni cancelar -> 400 Bad Request
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/delivery")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryStatus\":\"PREPARING\",\"driverName\":\"Otro\",\"driverPhone\":\"+56911112222\"}"))
            .andExpect(status().isBadRequest());

        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/status")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderStatus\":\"PREPARING\"}"))
            .andExpect(status().isBadRequest());

        // ROLE_OPERATOR no puede confirmar dinero recibido en caja -> 403 Forbidden
        saveUser("Operador COD", "opcod@test.cl", "OperatorStrong2026!", Role.ROLE_OPERATOR);
        Cookie[] operatorCookies = loginCookies("opcod@test.cl", "OperatorStrong2026!");
        mockMvc.perform(post("/api/v1/admin/orders/" + orderId + "/settle-cod")
                .cookie(operatorCookies))
            .andExpect(status().isForbidden());

        // ROLE_ADMIN rinde/confirma dinero recibido -> payment APPROVED + audit COD_PAYMENT_SETTLED_BY_ADMIN
        mockMvc.perform(post("/api/v1/admin/orders/" + orderId + "/settle-cod")
                .cookie(adminCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.payment.status").value("APPROVED"));

        assertThat(auditLogRepository.findTop100ByActionOrderByTimestampDesc("COD_PAYMENT_SETTLED_BY_ADMIN"))
            .isNotEmpty();

        // Al consultar nuevamente la ficha de reparto ya figura pagado y monto por rendir en 0
        mockMvc.perform(get("/api/v1/delivery/" + deliveryToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.paymentStatus").value("APPROVED"))
            .andExpect(jsonPath("$.amountToCollectClp").value(0));

        // Orden ya entregada y pagada queda inmutable contra cancelación -> 400 Bad Request
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/status")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderStatus\":\"CANCELLED\"}"))
            .andExpect(status().isBadRequest());
    }

    @Test
    void managesStoreDriversWithTenantIsolation() throws Exception {
        Tenant tiendaB = tenantRepository.findBySlugIgnoreCase("tienda-b-drv").orElseGet(() -> {
            Tenant t = new Tenant();
            t.setSlug("tienda-b-drv");
            t.setName("Tienda B Drivers");
            t.setActive(true);
            return tenantRepository.save(t);
        });
        User adminB = new User();
        adminB.setTenantId(tiendaB.getId());
        adminB.setFullName("Admin B");
        adminB.setEmail("adminbdrv@test.cl");
        adminB.setPasswordHash(passwordEncoder.encode("AdminStrong2026!"));
        adminB.setPhoneWhatsapp("+56944445555");
        adminB.setRole(Role.ROLE_ADMIN);
        userRepository.save(adminB);

        saveUser("Operador Drivers", "opdrv@test.cl", "OperatorStrong2026!", Role.ROLE_OPERATOR);

        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");
        Cookie[] operatorCookies = loginCookies("opdrv@test.cl", "OperatorStrong2026!");

        // Admin crea repartidor
        MvcResult created = mockMvc.perform(post("/api/v1/admin/drivers")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Matías Furgón\",\"phone\":\"+56966667777\",\"vehicleInfo\":\"Furgón Blanco ABCD12\"}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.name").value("Matías Furgón"))
            .andExpect(jsonPath("$.active").value(true))
            .andReturn();
        String driverId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText();

        // Operador puede listar repartidores (200), pero no crear ni desactivar (403)
        mockMvc.perform(get("/api/v1/admin/drivers").cookie(operatorCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].name").value("Matías Furgón"));

        mockMvc.perform(post("/api/v1/admin/drivers")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Otro\",\"phone\":\"+56911112222\"}"))
            .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/admin/drivers/" + driverId + "/toggle").cookie(operatorCookies))
            .andExpect(status().isForbidden());

        // Admin puede hacer toggle de estado
        mockMvc.perform(patch("/api/v1/admin/drivers/" + driverId + "/toggle").cookie(adminCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(false));

        // Aislamiento multi-tenant: Admin B no ve ni puede modificar el repartidor de Patitas
        MvcResult loginB = mockMvc.perform(post("/api/v1/auth/login")
                .header("X-Tenant-Slug", "tienda-b-drv")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"adminbdrv@test.cl\",\"password\":\"AdminStrong2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie[] adminBCookies = loginB.getResponse().getCookies();

        mockMvc.perform(get("/api/v1/admin/drivers")
                .header("X-Tenant-Slug", "tienda-b-drv")
                .cookie(adminBCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(0));

        mockMvc.perform(patch("/api/v1/admin/drivers/" + driverId + "/toggle")
                .header("X-Tenant-Slug", "tienda-b-drv")
                .cookie(adminBCookies))
            .andExpect(status().isNotFound());
    }

    @Test
    void editsDeletesUnusedProductAndArchivesProductWithOrders() throws Exception {
        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");

        // Crear producto sin ventas para editarlo y luego eliminarlo
        String createProdBody = """
            {
              "name": "Snack Natural Test",
              "slug": "snack-natural-test",
              "description": "Snack de prueba",
              "petType": "DOG",
              "lifeStage": "ADULT",
              "foodType": "SNACKS",
              "brand": "Patitas",
              "imageUrl": "https://images.unsplash.com/photo-1589924691995-400dc9ecc119",
              "active": true,
              "variants": [
                { "weightKg": 0.5, "sku": "SNK-TEST-05", "priceClp": 4990, "subscriptionDiscountPercent": 10, "stock": 10 }
              ]
            }
            """;

        MvcResult createdProd = mockMvc.perform(post("/api/v1/admin/products")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content(createProdBody))
            .andExpect(status().isCreated())
            .andReturn();
        String unusedId = objectMapper.readTree(createdProd.getResponse().getContentAsString()).get("id").asText();

        String updateProdBody = """
            {
              "name": "Snack Natural Editado",
              "slug": "snack-natural-test",
              "description": "Descripción editada",
              "petType": "DOG",
              "lifeStage": "ADULT",
              "foodType": "SNACKS",
              "brand": "Patitas Pro",
              "imageUrl": "https://images.unsplash.com/photo-1589924691995-400dc9ecc119",
              "active": true
            }
            """;

        mockMvc.perform(put("/api/v1/admin/products/" + unusedId)
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content(updateProdBody))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Snack Natural Editado"))
            .andExpect(jsonPath("$.brand").value("Patitas Pro"));

        assertThat(auditLogRepository.findTop100ByActionOrderByTimestampDesc("PRODUCT_UPDATED"))
            .isNotEmpty();

        // Producto sin ventas ni suscripciones se elimina definitivamente
        mockMvc.perform(delete("/api/v1/admin/products/" + unusedId).cookie(adminCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.deleted").value(true))
            .andExpect(jsonPath("$.archived").value(false));

        // Producto original con orden/suscripción se archiva (no rompe historial FK)
        mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "customerName": "Cliente A",
                      "customerEmail": "a@test.cl",
                      "customerWhatsapp": "+56911112222",
                      "deliveryType": "STORE_PICKUP",
                      "scheduledDeliveryDate": "2026-05-06",
                      "paymentMethod": "CASH_ON_DELIVERY",
                      "items": [{ "variantId": "%s", "quantity": 1, "isSubscription": false }]
                    }
                    """.formatted(variantId)))
            .andExpect(status().isCreated());

        mockMvc.perform(delete("/api/v1/admin/products/" + productId).cookie(adminCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.deleted").value(false))
            .andExpect(jsonPath("$.archived").value(true));
    }

    @Test
    void exposesWebpayEnabledOnlyWhenTenantHasProductionEnvAndCommerceCode() throws Exception {
        Tenant t = tenantRepository.findById(patitasTenantId).orElseThrow();
        t.setWebpayEnv("TEST");
        t.setWebpayCommerceCode(null);
        tenantRepository.save(t);

        mockMvc.perform(get("/api/v1/public/tenant"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.webpayEnabled").value(false))
            .andExpect(jsonPath("$.shippingCostClp").value(3990))
            .andExpect(jsonPath("$.freeShippingThresholdClp").value(45000));

        // PRODUCTION sin código de comercio -> false
        t.setWebpayEnv("PRODUCTION");
        t.setWebpayCommerceCode("   ");
        tenantRepository.save(t);

        mockMvc.perform(get("/api/v1/storefront/config"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.webpayEnabled").value(false));

        // PRODUCTION con código de comercio -> true
        t.setWebpayCommerceCode("597012345678");
        tenantRepository.save(t);

        mockMvc.perform(get("/api/v1/public/tenant"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.webpayEnabled").value(true));
    }

    @Test
    void updatesTenantDeliveryDaysAndBankTransferInfoAndFiltersDeliverySlots() throws Exception {
        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");

        // Fixed clock en SecurityHardeningIntegrationTest: Lunes 2026-05-04 10:00 America/Santiago
        // Cambiamos días de despacho a Martes (2) y Jueves (4)
        mockMvc.perform(put("/api/v1/admin/tenant/settings")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "deliveryDaysLabel": "Mar / Jue",
                      "deliveryDaysOfWeek": "4,2",
                      "bankTransferInfo": "Banco Estado\\nCuenta RUT 12345678-9\\npagos@tiendatest.cl"
                    }
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.deliveryDaysLabel").value("Mar / Jue"))
            .andExpect(jsonPath("$.deliveryDaysOfWeek").value("2,4"))
            .andExpect(jsonPath("$.bankTransferInfo", containsString("Banco Estado")));

        // Endpoint público refleja la nueva configuración
        mockMvc.perform(get("/api/v1/public/tenant"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.deliveryDaysLabel").value("Mar / Jue"))
            .andExpect(jsonPath("$.deliveryDaysOfWeek").value("2,4"))
            .andExpect(jsonPath("$.bankTransferInfo", containsString("Cuenta RUT 12345678-9")));

        // Los cupos disponibles solo deben incluir Martes (2026-05-05) y Jueves (2026-05-07), etc.
        mockMvc.perform(get("/api/v1/delivery-slots"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.slots[0].date").value("2026-05-05"))
            .andExpect(jsonPath("$.slots[1].date").value("2026-05-07"));
    }

    @Test
    void processesOrderReturnWithOptionalRestockExcludesFromRevenueAndSavesReturnPolicy() throws Exception {
        saveUser("Operador Ret", "opret@test.cl", "OperatorStrong2026!", Role.ROLE_OPERATOR);
        Cookie[] customerCookies = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");
        Cookie[] operatorCookies = loginCookies("opret@test.cl", "OperatorStrong2026!");

        int initialStock = productVariantRepository.findById(variantId).orElseThrow().getStock();

        MvcResult created = mockMvc.perform(post("/api/v1/orders")
                .cookie(customerCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "customerName": "Cliente Retorno",
                      "customerEmail": "a@test.cl",
                      "customerWhatsapp": "+56911112222",
                      "deliveryType": "STORE_PICKUP",
                      "scheduledDeliveryDate": "2026-05-06",
                      "paymentMethod": "CASH_ON_DELIVERY",
                      "items": [{ "variantId": "%s", "quantity": 2, "isSubscription": false }]
                    }
                    """.formatted(variantId)))
            .andExpect(status().isCreated())
            .andReturn();

        JsonNode createdNode = objectMapper.readTree(created.getResponse().getContentAsString());
        String orderId = createdNode.get("id").asText();
        assertThat(productVariantRepository.findById(variantId).orElseThrow().getStock())
            .isEqualTo(initialStock - 2);

        // Orden en CREATED no puede devolverse (400 Bad Request)
        mockMvc.perform(post("/api/v1/admin/orders/" + orderId + "/return")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Producto dañado\",\"restock\":true}"))
            .andExpect(status().isBadRequest());

        // Llevar retiro en tienda a DELIVERED
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/status")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderStatus\":\"DELIVERED\"}"))
            .andExpect(status().isOk());

        // Verificar que antes de devolver suma en paidRevenueClp
        mockMvc.perform(get("/api/v1/admin/orders/summary").cookie(adminCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.paidRevenueClp").value(160000));

        // Operador bloqueado para registrar devoluciones (403)
        mockMvc.perform(post("/api/v1/admin/orders/" + orderId + "/return")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Cliente desiste\",\"restock\":true}"))
            .andExpect(status().isForbidden());

        // Admin registra devolución con reingreso de stock -> REFUNDED + stock restaurado + audit
        mockMvc.perform(post("/api/v1/admin/orders/" + orderId + "/return")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Producto dañado o defectuoso\",\"restock\":true}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.orderStatus").value("REFUNDED"))
            .andExpect(jsonPath("$.returnReason").value("Producto dañado o defectuoso"))
            .andExpect(jsonPath("$.restockedOnReturn").value(true));

        assertThat(productVariantRepository.findById(variantId).orElseThrow().getStock())
            .isEqualTo(initialStock);

        // Excluido de paidRevenueClp tras devolución
        mockMvc.perform(get("/api/v1/admin/orders/summary").cookie(adminCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.paidRevenueClp").value(0));

        assertThat(auditLogRepository.findTop100ByActionOrderByTimestampDesc("ORDER_RETURNED"))
            .isNotEmpty();

        // Guardar y exponer returnPolicy del tenant
        mockMvc.perform(put("/api/v1/admin/tenant/settings")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"returnPolicy\":\"Cambios y devoluciones dentro de 10 días con boleta.\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.returnPolicy").value("Cambios y devoluciones dentro de 10 días con boleta."));

        mockMvc.perform(get("/api/v1/public/tenant"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.returnPolicy").value("Cambios y devoluciones dentro de 10 días con boleta."));
    }

    @Test
    void computesPeriodDashboardMetricsAndEnforcesUniqueDailyCashClosures() throws Exception {
        saveUser("Operador Caja", "opcaja@test.cl", "OperatorStrong2026!", Role.ROLE_OPERATOR);
        Cookie[] customerCookies = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");
        Cookie[] operatorCookies = loginCookies("opcaja@test.cl", "OperatorStrong2026!");

        // Orden 1: suscripción (80.000 - 15% = 68.000), retiro en tienda -> net = 68.000, ahorro = 12.000
        MvcResult r1 = mockMvc.perform(post("/api/v1/orders")
                .cookie(customerCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "customerName": "Cliente Uno",
                      "customerEmail": "a@test.cl",
                      "customerWhatsapp": "+56911112222",
                      "deliveryType": "STORE_PICKUP",
                      "scheduledDeliveryDate": "2026-05-06",
                      "paymentMethod": "CASH_ON_DELIVERY",
                      "items": [{ "variantId": "%s", "quantity": 1, "isSubscription": true }]
                    }
                    """.formatted(variantId)))
            .andExpect(status().isCreated())
            .andReturn();
        JsonNode o1 = objectMapper.readTree(r1.getResponse().getContentAsString());
        String order1Id = o1.get("id").asText();
        LocalDate orderLocalDate = orderRepository.findById(UUID.fromString(order1Id))
            .orElseThrow()
            .getCreatedAt()
            .atZoneSameInstant(ClockConfig.SANTIAGO_ZONE)
            .toLocalDate();

        // Orden 2: compra normal (80.000), la entregamos y luego la devolvemos -> debe sumar en returnsTotal
        MvcResult r2 = mockMvc.perform(post("/api/v1/orders")
                .cookie(customerCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "customerName": "Cliente Dos",
                      "customerEmail": "a@test.cl",
                      "customerWhatsapp": "+56911112222",
                      "deliveryType": "STORE_PICKUP",
                      "scheduledDeliveryDate": "2026-05-06",
                      "paymentMethod": "CASH_ON_DELIVERY",
                      "items": [{ "variantId": "%s", "quantity": 1, "isSubscription": false }]
                    }
                    """.formatted(variantId)))
            .andExpect(status().isCreated())
            .andReturn();
        String order2Id = objectMapper.readTree(r2.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(patch("/api/v1/admin/orders/" + order1Id + "/status")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderStatus\":\"CONFIRMED\"}"))
            .andExpect(status().isOk());

        mockMvc.perform(patch("/api/v1/admin/orders/" + order2Id + "/status")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"orderStatus\":\"DELIVERED\"}"))
            .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/admin/orders/" + order2Id + "/return")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Cliente desiste / retracto\",\"restock\":true}"))
            .andExpect(status().isOk());

        // Métricas DAILY en la fecha real de creación
        mockMvc.perform(get("/api/v1/admin/dashboard/summary")
                .cookie(adminCookies)
                .param("period", "DAILY")
                .param("date", orderLocalDate.toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.period").value("DAILY"))
            .andExpect(jsonPath("$.totalRevenue").value(68000))
            .andExpect(jsonPath("$.ordersCount").value(1))
            .andExpect(jsonPath("$.averageTicket").value(68000))
            .andExpect(jsonPath("$.discountsTotal").value(12000))
            .andExpect(jsonPath("$.returnsTotal").value(80000))
            .andExpect(jsonPath("$.returnsCount").value(1))
            .andExpect(jsonPath("$.paymentMethodBreakdown[0].paymentMethod").value("CASH_ON_DELIVERY"))
            .andExpect(jsonPath("$.breakdown.length()").value(24));

        // Operador bloqueado (403) para cerrar caja
        mockMvc.perform(post("/api/v1/admin/cash-closures")
                .cookie(operatorCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"closureDate\":\"%s\",\"notes\":\"Intento operador\"}".formatted(orderLocalDate)))
            .andExpect(status().isForbidden());

        // Admin registra cierre de caja diario -> 201 Created
        mockMvc.perform(post("/api/v1/admin/cash-closures")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"closureDate\":\"%s\",\"notes\":\"Cuadratura Transbank OK\"}".formatted(orderLocalDate)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.totalSales").value(148000))
            .andExpect(jsonPath("$.totalReturns").value(80000))
            .andExpect(jsonPath("$.netTotal").value(68000))
            .andExpect(jsonPath("$.ordersCount").value(1))
            .andExpect(jsonPath("$.closedByEmail").value("adminsec@test.cl"));

        // Segundo cierre el mismo día -> 409 Conflict
        mockMvc.perform(post("/api/v1/admin/cash-closures")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"closureDate\":\"%s\"}".formatted(orderLocalDate)))
            .andExpect(status().isConflict());

        // Historial de cierres
        MvcResult listRes = mockMvc.perform(get("/api/v1/admin/cash-closures").cookie(adminCookies))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].notes").value("Cuadratura Transbank OK"))
            .andReturn();
        String closureId = objectMapper.readTree(listRes.getResponse().getContentAsString()).get(0).get("id").asText();

        // Operador bloqueado (403) para reabrir cierre
        mockMvc.perform(delete("/api/v1/admin/cash-closures/" + closureId).cookie(operatorCookies))
            .andExpect(status().isForbidden());

        // Admin reabre/anula cierre -> 204 No Content + CASH_CLOSURE_REOPENED en audit_logs
        mockMvc.perform(delete("/api/v1/admin/cash-closures/" + closureId).cookie(adminCookies))
            .andExpect(status().isNoContent());

        assertThat(auditLogRepository.findTop100ByActionOrderByTimestampDesc("CASH_CLOSURE_REOPENED"))
            .isNotEmpty();

        // Queda habilitado para volver a registrar el cierre del mismo día -> 201 Created
        mockMvc.perform(post("/api/v1/admin/cash-closures")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"closureDate\":\"%s\",\"notes\":\"Cierre corregido\"}".formatted(orderLocalDate)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.notes").value("Cierre corregido"));
    }

    @Test
    void enforcesTrackingTokenAndRedactsDriverPiiOnPublicTracking() throws Exception {
        Cookie[] cookiesA = loginCookies("a@test.cl", "ClienteStrong2026!");
        Cookie[] cookiesB = loginCookies("b@test.cl", "ClienteStrong2026!");
        Cookie[] adminCookies = loginCookies("adminsec@test.cl", "AdminStrong2026!");

        MvcResult res = mockMvc.perform(post("/api/v1/orders")
                .cookie(cookiesA)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "customerName": "Cliente Tracking",
                      "customerEmail": "a@test.cl",
                      "customerWhatsapp": "+56911112222",
                      "deliveryType": "DELIVERY",
                      "shippingAddress": "Providencia 1234",
                      "commune": "Providencia",
                      "scheduledDeliveryDate": "2026-05-06",
                      "paymentMethod": "CASH_ON_DELIVERY",
                      "items": [{ "variantId": "%s", "quantity": 1, "isSubscription": false }]
                    }
                    """.formatted(variantId)))
            .andExpect(status().isCreated())
            .andReturn();

        JsonNode created = objectMapper.readTree(res.getResponse().getContentAsString());
        String orderId = created.get("id").asText();
        String orderNumber = created.get("orderNumber").asText();
        String trackingToken = created.get("trackingToken").asText();
        assertThat(trackingToken).isNotBlank();

        // Asignar repartidor
        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/delivery")
                .cookie(adminCookies)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"deliveryStatus\":\"OUT_FOR_DELIVERY\",\"driverName\":\"Pedro Soto\",\"driverPhone\":\"+56955554444\"}"))
            .andExpect(status().isOk());

        // Anónimo sin token o con token inválido -> 404
        mockMvc.perform(get("/api/v1/orders/track/" + orderNumber))
            .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/v1/orders/track/" + orderNumber)
                .param("token", UUID.randomUUID().toString()))
            .andExpect(status().isNotFound());

        // Otro cliente autenticado sin token -> 404
        mockMvc.perform(get("/api/v1/orders/track/" + orderNumber).cookie(cookiesB))
            .andExpect(status().isNotFound());

        // Dueño autenticado sin token -> 200 con datos completos del repartidor
        mockMvc.perform(get("/api/v1/orders/track/" + orderNumber).cookie(cookiesA))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.driverName").value("Pedro Soto"))
            .andExpect(jsonPath("$.driverPhone").value("+56955554444"));

        // Anónimo con trackingToken válido -> 200 solo primer nombre, sin teléfono
        MvcResult anonRes = mockMvc.perform(get("/api/v1/orders/track/" + orderNumber)
                .param("token", trackingToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.driverName").value("Pedro"))
            .andReturn();
        assertThat(objectMapper.readTree(anonRes.getResponse().getContentAsString()).get("driverPhone").isNull())
            .isTrue();
    }
}
