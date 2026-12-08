package cl.patitas.ecommerce;

import cl.patitas.ecommerce.config.ClockConfig;
import cl.patitas.ecommerce.domain.entity.Product;
import cl.patitas.ecommerce.domain.entity.ProductVariant;
import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.FoodType;
import cl.patitas.ecommerce.domain.enums.LifeStage;
import cl.patitas.ecommerce.domain.enums.PetType;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.repository.AuditLogRepository;
import cl.patitas.ecommerce.repository.CategoryRepository;
import cl.patitas.ecommerce.repository.CouponRepository;
import cl.patitas.ecommerce.repository.OrderRepository;
import cl.patitas.ecommerce.repository.ProductRepository;
import cl.patitas.ecommerce.repository.ProductVariantRepository;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.repository.UserRepository;
import cl.patitas.ecommerce.security.AuthCookieService;
import cl.patitas.ecommerce.security.RateLimitingFilter;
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
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OrderAndAdminIntegrationTest {

    @TestConfiguration
    static class FixedClockConfig {
        @Bean
        @Primary
        Clock testSantiagoClock() {
            // Lunes 2026-05-04 15:30 America/Santiago (post-corte 14:00 -> próximo despacho Miércoles 2026-05-06)
            return Clock.fixed(
                LocalDateTime.of(2026, 5, 4, 15, 30).atZone(ClockConfig.SANTIAGO_ZONE).toInstant(),
                ClockConfig.SANTIAGO_ZONE
            );
        }
    }

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private ProductRepository productRepository;
    @Autowired
    private ProductVariantRepository variantRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private OrderRepository orderRepository;
    @Autowired
    private TenantRepository tenantRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private RateLimitingFilter rateLimitingFilter;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private CouponRepository couponRepository;
    @Autowired
    private AuditLogRepository auditLogRepository;

    private UUID variantId;

    @BeforeEach
    void setUpData() {
        rateLimitingFilter.clearBuckets();
        auditLogRepository.deleteAll();
        couponRepository.deleteAll();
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

        User admin = new User();
        admin.setTenantId(patitas.getId());
        admin.setFullName("Admin Test");
        admin.setEmail("admin@test.cl");
        admin.setPasswordHash(passwordEncoder.encode("AdminTest2026!"));
        admin.setPhoneWhatsapp("+56987654321");
        admin.setRole(Role.ROLE_ADMIN);
        userRepository.save(admin);

        User customer = new User();
        customer.setTenantId(patitas.getId());
        customer.setFullName("Cliente Test");
        customer.setEmail("cliente@test.cl");
        customer.setPasswordHash(passwordEncoder.encode("ClienteTest2026!"));
        customer.setPhoneWhatsapp("+56977778888");
        customer.setRole(Role.ROLE_CUSTOMER);
        userRepository.save(customer);

        Product product = new Product();
        product.setTenantId(patitas.getId());
        product.setName("Acana Puppy");
        product.setSlug("acana-puppy-test");
        product.setDescription("Alimento completo para cachorros.");
        product.setPetType(PetType.DOG);
        product.setLifeStage(LifeStage.PUPPY);
        product.setFoodType(FoodType.DRY);
        product.setBrand("Acana");
        product.setImageUrl("https://example.com/acana.jpg");
        product.setActive(true);

        ProductVariant variant = new ProductVariant();
        variant.setWeightKg(new BigDecimal("10.00"));
        variant.setSku("ACA-TEST-10");
        variant.setPriceClp(70000);
        variant.setSubscriptionDiscountPercent(10);
        variant.setStock(10);
        product.addVariant(variant);

        Product saved = productRepository.save(product);
        variantId = saved.getVariants().getFirst().getId();
    }

    @Test
    void rejectsManipulatedTuesdayDeliveryDate() throws Exception {
        MvcResult custLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"cliente@test.cl\",\"password\":\"ClienteTest2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie customerCookie = custLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        String body = """
            {
              "customerName": "Sofía Silva",
              "customerEmail": "sofia@test.cl",
              "customerWhatsapp": "+56955551111",
              "deliveryType": "DELIVERY",
              "shippingAddress": "Los Leones 123",
              "commune": "Providencia",
              "scheduledDeliveryDate": "2026-05-05",
              "paymentMethod": "WEBPAY_PLUS",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        // Anónimo no puede crear orden -> 401
        mockMvc.perform(post("/api/v1/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isUnauthorized());

        // Autenticado con fecha inválida -> 400
        mockMvc.perform(post("/api/v1/orders")
                .cookie(customerCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").exists());
    }

    @Test
    void bankTransferFlowAdminApprovalAndDispatchRouteSheet() throws Exception {
        MvcResult custLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"cliente@test.cl\",\"password\":\"ClienteTest2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie customerCookie = custLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        String orderBody = """
            {
              "customerName": "Pedro Pascal",
              "customerEmail": "pedro@test.cl",
              "customerWhatsapp": "+56977778888",
              "deliveryType": "DELIVERY",
              "shippingAddress": "Av. Apoquindo 4500",
              "commune": "Las Condes",
              "scheduledDeliveryDate": "2026-05-06",
              "paymentMethod": "BANK_TRANSFER",
              "transferReceiptUrl": "https://comprobantes.cl/12345.pdf",
              "items": [
                { "variantId": "%s", "quantity": 2, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        MvcResult createResult = mockMvc.perform(post("/api/v1/orders")
                .cookie(customerCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(orderBody))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.orderStatus").value("CREATED"))
            .andExpect(jsonPath("$.payment.status").value("AWAITING_VERIFICATION"))
            .andExpect(jsonPath("$.shippingCostClp").value(0))
            .andReturn();

        JsonNode createdJson = objectMapper.readTree(createResult.getResponse().getContentAsString());
        String orderId = createdJson.get("id").asText();

        assertThat(variantRepository.findById(variantId).orElseThrow().getStock()).isEqualTo(10);

        // Login Admin -> recibe cookie HttpOnly patitas_access_token
        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"admin@test.cl\",\"password\":\"AdminTest2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie adminAccessCookie = loginResult.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);
        assertThat(adminAccessCookie).isNotNull();

        // Aprobar transferencia -> CONFIRMED y descuenta stock a 8
        mockMvc.perform(post("/api/v1/admin/orders/" + orderId + "/approve-transfer")
                .cookie(adminAccessCookie))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.orderStatus").value("CONFIRMED"))
            .andExpect(jsonPath("$.payment.status").value("APPROVED"));

        assertThat(variantRepository.findById(variantId).orElseThrow().getStock()).isEqualTo(8);

        // Consultar hoja de ruta agrupada por Lunes/Miércoles/Viernes
        mockMvc.perform(get("/api/v1/admin/dispatch-routes")
                .cookie(adminAccessCookie))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalScheduledOrders").value(1))
            .andExpect(jsonPath("$.sheets[0].deliveryDate").value("2026-05-06"))
            .andExpect(jsonPath("$.sheets[0].stops[0].commune").value("Las Condes"));
    }
}
