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

    private Long patitasTenantId;
    private User customerA;
    private User customerB;
    private User adminUser;
    private UUID variantId;
    private UUID subscriptionAId;

    @BeforeEach
    void setUp() {
        rateLimitingFilter.clearBuckets();
        tokenBlacklistService.clear();
        subscriptionRepository.deleteAll();
        orderRepository.deleteAll();
        productRepository.deleteAll();
        userRepository.deleteAll();

        Tenant patitas = tenantRepository.findBySlugIgnoreCase("patitas").orElseGet(() -> {
            Tenant t = new Tenant();
            t.setSlug("patitas");
            t.setName("Patitas Pet Shop");
            t.setActive(true);
            return tenantRepository.save(t);
        });
        patitasTenantId = patitas.getId();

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
            .andExpect(header().string("Content-Security-Policy", containsString("webpay3gint.transbank.cl")));

        // Admin sí accede a endpoint protegido
        mockMvc.perform(get("/api/v1/admin/orders").cookie(adminCookies))
            .andExpect(status().isOk());
    }
}
