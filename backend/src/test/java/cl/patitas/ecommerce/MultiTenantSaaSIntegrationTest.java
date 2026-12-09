package cl.patitas.ecommerce;

import cl.patitas.ecommerce.config.ClockConfig;
import cl.patitas.ecommerce.domain.entity.Order;
import cl.patitas.ecommerce.domain.entity.Product;
import cl.patitas.ecommerce.domain.entity.ProductVariant;
import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.DeliveryType;
import cl.patitas.ecommerce.domain.enums.FoodType;
import cl.patitas.ecommerce.domain.enums.LifeStage;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.domain.enums.PetType;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.repository.AuditLogRepository;
import cl.patitas.ecommerce.repository.CategoryRepository;
import cl.patitas.ecommerce.repository.CouponRepository;
import cl.patitas.ecommerce.repository.OrderRepository;
import cl.patitas.ecommerce.repository.ProductRepository;
import cl.patitas.ecommerce.repository.SubscriptionRepository;
import cl.patitas.ecommerce.repository.TenantPaymentRepository;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.repository.UserRepository;
import cl.patitas.ecommerce.security.AuthCookieService;
import cl.patitas.ecommerce.security.RateLimitingFilter;
import cl.patitas.ecommerce.service.TenantBillingScheduler;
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
import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MultiTenantSaaSIntegrationTest {

    @TestConfiguration
    static class FixedClockConfig {
        @Bean
        @Primary
        Clock saasTestClock() {
            return Clock.fixed(
                LocalDateTime.of(2026, 5, 4, 10, 0).atZone(ClockConfig.SANTIAGO_ZONE).toInstant(),
                ClockConfig.SANTIAGO_ZONE
            );
        }
    }

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private TenantRepository tenantRepository;
    @Autowired
    private TenantPaymentRepository tenantPaymentRepository;
    @Autowired
    private TenantBillingScheduler tenantBillingScheduler;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ProductRepository productRepository;
    @Autowired
    private OrderRepository orderRepository;
    @Autowired
    private SubscriptionRepository subscriptionRepository;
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

    private Long patitasId;

    @BeforeEach
    void setUp() {
        rateLimitingFilter.clearBuckets();
        auditLogRepository.deleteAll();
        couponRepository.deleteAll();
        subscriptionRepository.deleteAll();
        orderRepository.deleteAll();
        productRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();
        tenantPaymentRepository.deleteAll();
        tenantRepository.deleteAll();

        Tenant patitas = new Tenant();
        patitas.setSlug("patitas");
        patitas.setName("Patitas Pet Shop");
        patitas.setWhatsappNumber("+56987654321");
        patitas.setPrimaryColor("#4A6B5D");
        patitas.setMonthlyFeeClp(new BigDecimal("29990.00"));
        patitas.setBillingStatus("PAID");
        patitas.setNextBillingDate(LocalDate.of(2026, 6, 3));
        patitas.setGraceDays(3);
        patitas.setActive(true);
        patitas.setPlan("PRO");
        patitasId = tenantRepository.save(patitas).getId();

        User adminPatitas = new User();
        adminPatitas.setTenantId(patitasId);
        adminPatitas.setFullName("Admin Patitas");
        adminPatitas.setEmail("admin@patitascl.cl");
        adminPatitas.setPasswordHash(passwordEncoder.encode("AdminPatitas2026!"));
        adminPatitas.setPhoneWhatsapp("+56987654321");
        adminPatitas.setRole(Role.ROLE_ADMIN);
        userRepository.save(adminPatitas);

        User superAdmin = new User();
        superAdmin.setTenantId(patitasId);
        superAdmin.setFullName("Super Admin Fodtech");
        superAdmin.setEmail("superadmin@fodtech.cl");
        superAdmin.setPasswordHash(passwordEncoder.encode("SuperAdminFodtech2026!"));
        superAdmin.setPhoneWhatsapp("+56987654321");
        superAdmin.setRole(Role.ROLE_SUPER_ADMIN);
        userRepository.save(superAdmin);

        Product p = new Product();
        p.setTenantId(patitasId);
        p.setName("Orijen Patitas");
        p.setSlug("orijen-patitas");
        p.setDescription("Solo para tienda patitas.");
        p.setPetType(PetType.DOG);
        p.setLifeStage(LifeStage.ADULT);
        p.setFoodType(FoodType.DRY);
        p.setBrand("Orijen");
        p.setImageUrl("https://images.unsplash.com/photo-1589924691995-400dc9ecc119");
        p.setActive(true);

        ProductVariant v = new ProductVariant();
        v.setWeightKg(new BigDecimal("3.00"));
        v.setSku("PAT-MT-3KG");
        v.setPriceClp(32990);
        v.setSubscriptionDiscountPercent(10);
        v.setStock(10);
        p.addVariant(v);
        productRepository.save(p);
    }

    @Test
    void storefrontResolvesDefaultHeaderAndSubdomainAndBlocksUnknownTenants() throws Exception {
        // 1. Default host -> patitas
        mockMvc.perform(get("/api/v1/storefront/config"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.slug").value("patitas"))
            .andExpect(jsonPath("$.name").value("Patitas Pet Shop"))
            .andExpect(jsonPath("$.primaryColor").value("#4A6B5D"));

        // 2. Tenant inexistente -> 404
        mockMvc.perform(get("/api/v1/storefront/config")
                .header("X-Tenant-Slug", "tienda-fantasma"))
            .andExpect(status().isNotFound());
    }

    @Test
    void superAdminCreatesManagesSuspendsTenantsAndEnforcesStrictIsolation() throws Exception {
        // 1. Admin regular no puede acceder a /api/v1/superadmin/tenants -> 403
        MvcResult adminLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"admin@patitascl.cl\",\"password\":\"AdminPatitas2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie patitasAdminCookie = adminLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        mockMvc.perform(get("/api/v1/superadmin/tenants").cookie(patitasAdminCookie))
            .andExpect(status().isForbidden());

        // 2. SuperAdmin inicia sesión y crea nueva tienda 'cliente1'
        MvcResult superLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"superadmin@fodtech.cl\",\"password\":\"SuperAdminFodtech2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie superCookie = superLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        String createTenantBody = """
            {
              "slug": "cliente1",
              "name": "Huellitas del Sur",
              "whatsappNumber": "+56999998888",
              "primaryColor": "#D47858",
              "plan": "ENTERPRISE",
              "adminFullName": "Sofía Admin",
              "adminEmail": "admin@huellitas.cl",
              "adminPassword": "HuellitasAdmin2026!",
              "adminPhoneWhatsapp": "+56999998888"
            }
            """;

        MvcResult createdTenantRes = mockMvc.perform(post("/api/v1/superadmin/tenants")
                .cookie(superCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(createTenantBody))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.slug").value("cliente1"))
            .andExpect(jsonPath("$.plan").value("ENTERPRISE"))
            .andReturn();

        Long cliente1Id = tenantRepository.findBySlugIgnoreCase("cliente1").orElseThrow().getId();
        assertThat(createdTenantRes.getResponse().getContentAsString()).contains("Huellitas del Sur");

        // 3. Resolución por subdominio Origin: https://cliente1.tienda.fodtech.cl
        mockMvc.perform(get("/api/v1/storefront/config")
                .header("Origin", "https://cliente1.tienda.fodtech.cl"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.slug").value("cliente1"))
            .andExpect(jsonPath("$.name").value("Huellitas del Sur"))
            .andExpect(jsonPath("$.primaryColor").value("#D47858"));

        // 4. Aislamiento de catálogo: productos de 'patitas' NO se ven en 'cliente1'
        mockMvc.perform(get("/api/v1/products"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(1)));

        mockMvc.perform(get("/api/v1/products")
                .header("X-Tenant-Slug", "cliente1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(0)));

        // 5. Mismo correo puede registrarse en ambas tiendas de forma independiente
        String sameEmailPayload = """
            {
              "fullName": "Camila Cliente",
              "email": "camila@shared.cl",
              "password": "CamilaPassword2026!",
              "phoneWhatsapp": "+56912345678"
            }
            """;
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(sameEmailPayload))
            .andExpect(status().isCreated());

        mockMvc.perform(post("/api/v1/auth/register")
                .header("X-Tenant-Slug", "cliente1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(sameEmailPayload))
            .andExpect(status().isCreated());

        // 6. JWT emitido para 'patitas' es rechazado con 403 al usarlo contra 'cliente1'
        mockMvc.perform(get("/api/v1/admin/orders")
                .header("X-Tenant-Slug", "cliente1")
                .cookie(patitasAdminCookie))
            .andExpect(status().isForbidden());

        // 7. SuperAdmin suspende 'cliente1' -> tráfico hacia 'cliente1' responde 403 y luego la reactiva
        mockMvc.perform(patch("/api/v1/superadmin/tenants/" + cliente1Id + "/status")
                .cookie(superCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"active\":false}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(false));

        mockMvc.perform(get("/api/v1/storefront/config")
                .header("X-Tenant-Slug", "cliente1"))
            .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/superadmin/tenants/" + cliente1Id + "/status")
                .cookie(superCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"active\":true}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.active").value(true));
    }

    @Test
    void superAdminMetricsAndAdminPasswordResetWorkWithRealData() throws Exception {
        // Crear orden confirmada en patitas y orden anulada para validar filtro de GMV
        Order confirmedOrder = new Order();
        confirmedOrder.setTenantId(patitasId);
        confirmedOrder.setOrderNumber("PAT-CONF-001");
        confirmedOrder.setCustomerName("Cliente Uno");
        confirmedOrder.setCustomerEmail("c1@patitascl.cl");
        confirmedOrder.setCustomerWhatsapp("+56911112222");
        confirmedOrder.setDeliveryType(DeliveryType.STORE_PICKUP);
        confirmedOrder.setScheduledDeliveryDate(LocalDate.of(2026, 5, 4));
        confirmedOrder.setDeliveryTimeWindow("10:00 - 18:00");
        confirmedOrder.setSubtotalClp(45000);
        confirmedOrder.setShippingCostClp(0);
        confirmedOrder.setTotalClp(45000);
        confirmedOrder.setOrderStatus(OrderStatus.CONFIRMED);
        orderRepository.save(confirmedOrder);

        Order cancelledOrder = new Order();
        cancelledOrder.setTenantId(patitasId);
        cancelledOrder.setOrderNumber("PAT-CANC-002");
        cancelledOrder.setCustomerName("Cliente Dos");
        cancelledOrder.setCustomerEmail("c2@patitascl.cl");
        cancelledOrder.setCustomerWhatsapp("+56933334444");
        cancelledOrder.setDeliveryType(DeliveryType.STORE_PICKUP);
        cancelledOrder.setScheduledDeliveryDate(LocalDate.of(2026, 5, 4));
        cancelledOrder.setDeliveryTimeWindow("10:00 - 18:00");
        cancelledOrder.setSubtotalClp(20000);
        cancelledOrder.setShippingCostClp(0);
        cancelledOrder.setTotalClp(20000);
        cancelledOrder.setOrderStatus(OrderStatus.CANCELLED);
        orderRepository.save(cancelledOrder);

        Tenant secondTenant = new Tenant();
        secondTenant.setSlug("huellitas-vip");
        secondTenant.setName("Huellitas VIP");
        secondTenant.setActive(false);
        secondTenant.setPlan("ENTERPRISE");
        tenantRepository.save(secondTenant);

        MvcResult adminLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"admin@patitascl.cl\",\"password\":\"AdminPatitas2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie adminCookie = adminLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        mockMvc.perform(get("/api/v1/superadmin/metrics").cookie(adminCookie))
            .andExpect(status().isForbidden());

        MvcResult superLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"superadmin@fodtech.cl\",\"password\":\"SuperAdminFodtech2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie superCookie = superLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        mockMvc.perform(get("/api/v1/superadmin/metrics").cookie(superCookie))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalTenants").value(2))
            .andExpect(jsonPath("$.activeTenants").value(1))
            .andExpect(jsonPath("$.suspendedTenants").value(1))
            .andExpect(jsonPath("$.totalGlobalOrders").value(2))
            .andExpect(jsonPath("$.totalGrossRevenue").value(45000))
            .andExpect(jsonPath("$.tenantsByPlan.PRO").value(1))
            .andExpect(jsonPath("$.tenantsByPlan.ENTERPRISE").value(1));

        mockMvc.perform(get("/api/v1/superadmin/tenants").cookie(superCookie))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].productCount").value(1))
            .andExpect(jsonPath("$[0].orderCount").value(2));

        // Validar longitud mínima de 8 caracteres
        mockMvc.perform(patch("/api/v1/superadmin/tenants/" + patitasId + "/admin-password")
                .cookie(superCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"newPassword\":\"short\"}"))
            .andExpect(status().isBadRequest());

        // Restablecer contraseña del admin principal y verificar login con la nueva clave
        mockMvc.perform(patch("/api/v1/superadmin/tenants/" + patitasId + "/admin-password")
                .cookie(superCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"newPassword\":\"NuevaClave2026!\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.tenantId").value(patitasId))
            .andExpect(jsonPath("$.adminEmail").value("admin@patitascl.cl"));

        mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"admin@patitascl.cl\",\"password\":\"NuevaClave2026!\"}"))
            .andExpect(status().isOk());
    }

    @Test
    void billingSchedulerSuspendsOverduePaymentsReactivateAndAdminsCannotPlaceOrders() throws Exception {
        // 1. Subdominio limpio de 1 nivel *.fodtech.cl resuelve tenant
        mockMvc.perform(get("/api/v1/storefront/config")
                .header("Origin", "https://patitas.fodtech.cl"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.slug").value("patitas"));

        // 2. Crear tenant vencido (nextBillingDate + 3 < 2026-05-04) y otro por vencer (2026-05-08)
        Tenant overdueTenant = new Tenant();
        overdueTenant.setSlug("moroso-store");
        overdueTenant.setName("Tienda Morosa");
        overdueTenant.setPlan("BASIC");
        overdueTenant.setMonthlyFeeClp(new BigDecimal("19990.00"));
        overdueTenant.setBillingStatus("PAID");
        overdueTenant.setNextBillingDate(LocalDate.of(2026, 4, 25));
        overdueTenant.setGraceDays(3);
        overdueTenant.setActive(true);
        Long overdueId = tenantRepository.save(overdueTenant).getId();

        Tenant upcomingTenant = new Tenant();
        upcomingTenant.setSlug("pronto-vence");
        upcomingTenant.setName("Pronto Vence");
        upcomingTenant.setPlan("ENTERPRISE");
        upcomingTenant.setMonthlyFeeClp(new BigDecimal("49990.00"));
        upcomingTenant.setBillingStatus("PAID");
        upcomingTenant.setNextBillingDate(LocalDate.of(2026, 5, 8));
        upcomingTenant.setGraceDays(3);
        upcomingTenant.setActive(true);
        tenantRepository.save(upcomingTenant);

        // Scheduler suspende automáticamente el vencido
        int suspended = tenantBillingScheduler.suspendOverdueTenants();
        assertThat(suspended).isEqualTo(1);

        Tenant reloadedOverdue = tenantRepository.findById(overdueId).orElseThrow();
        assertThat(reloadedOverdue.isActive()).isFalse();
        assertThat(reloadedOverdue.getBillingStatus()).isEqualTo("OVERDUE");

        // Login SuperAdmin y consultar MRR y alertas
        MvcResult superLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"superadmin@fodtech.cl\",\"password\":\"SuperAdminFodtech2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie superCookie = superLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        mockMvc.perform(get("/api/v1/superadmin/metrics").cookie(superCookie))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.monthlyRecurringRevenueClp").value(79980)) // 29990 + 49990
            .andExpect(jsonPath("$.overdueTenantsCount").value(1))
            .andExpect(jsonPath("$.upcomingRenewalsCount").value(1));

        // 3. Registrar pago al comercio moroso -> reactiva y extiende 60 días desde 2026-05-04
        String paymentPayload = """
            {
              "amountClp": 39980,
              "paymentMethod": "TRANSFERENCIA",
              "referenceCode": "TRF-88221",
              "monthsPaid": 2,
              "notes": "Pago bimestral por transferencia"
            }
            """;

        mockMvc.perform(post("/api/v1/superadmin/tenants/" + overdueId + "/payments")
                .cookie(superCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(paymentPayload))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.amountClp").value(39980))
            .andExpect(jsonPath("$.periodStart").value("2026-05-04"))
            .andExpect(jsonPath("$.periodEnd").value("2026-07-03"));

        Tenant reactivated = tenantRepository.findById(overdueId).orElseThrow();
        assertThat(reactivated.isActive()).isTrue();
        assertThat(reactivated.getBillingStatus()).isEqualTo("PAID");

        mockMvc.perform(get("/api/v1/superadmin/tenants/" + overdueId + "/payments").cookie(superCookie))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].referenceCode").value("TRF-88221"));

        // 4. ROLE_ADMIN y ROLE_SUPER_ADMIN tienen prohibido crear órdenes (403 Forbidden)
        Product prod = productRepository.findAllByTenantIdOrderByNameAsc(patitasId).getFirst();
        String variantId = prod.getVariants().getFirst().getId().toString();
        String orderAttempt = """
            {
              "customerName": "Admin Intentando Comprar",
              "customerEmail": "admin@patitascl.cl",
              "customerWhatsapp": "+56987654321",
              "deliveryType": "STORE_PICKUP",
              "scheduledDeliveryDate": "2026-05-04",
              "paymentMethod": "CASH_ON_DELIVERY",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        MvcResult adminLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"admin@patitascl.cl\",\"password\":\"AdminPatitas2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie adminCookie = adminLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        mockMvc.perform(post("/api/v1/orders")
                .cookie(adminCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(orderAttempt))
            .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/orders")
                .cookie(superCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(orderAttempt))
            .andExpect(status().isForbidden());
    }

    @Test
    void platformDemosAllowClientAdminGuardAndDeliveryWorkflow() throws Exception {
        // 1. Endpoint público de demos lista comercios activos sin requerir auth
        mockMvc.perform(get("/api/v1/platform/demos"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].slug").value("patitas"));

        // 2. Crear cliente autenticado, rechazar anónimo (401) y crear pedido con sesión válida
        mockMvc.perform(post("/api/v1/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "fullName": "Camila Soto",
                      "email": "camila.soto@test.cl",
                      "password": "CamilaStrong2026!",
                      "phoneWhatsapp": "+56955551234",
                      "address": "Av. Providencia 1234",
                      "commune": "Providencia"
                    }
                    """))
            .andExpect(status().isCreated());

        MvcResult custLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"camila.soto@test.cl\",\"password\":\"CamilaStrong2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie custCookie = custLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        // Cliente actualiza su perfil y cambia su contraseña
        mockMvc.perform(patch("/api/v1/auth/profile")
                .cookie(custCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"fullName\":\"Camila Soto Pérez\",\"phoneWhatsapp\":\"+56955551234\",\"address\":\"Av. Italia 999\",\"commune\":\"Ñuñoa\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.fullName").value("Camila Soto Pérez"))
            .andExpect(jsonPath("$.commune").value("Ñuñoa"));

        MvcResult pwRes = mockMvc.perform(patch("/api/v1/auth/password")
                .cookie(custCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"currentPassword\":\"CamilaStrong2026!\",\"newPassword\":\"CamilaNueva2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        custCookie = pwRes.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        Product prod = productRepository.findAllByTenantIdOrderByNameAsc(patitasId).getFirst();
        String variantId = prod.getVariants().getFirst().getId().toString();
        String customerOrderBody = """
            {
              "customerName": "Camila Soto",
              "customerEmail": "camila.soto@test.cl",
              "customerWhatsapp": "+56955551234",
              "deliveryType": "DELIVERY",
              "shippingAddress": "Av. Providencia 1234",
              "commune": "Providencia",
              "scheduledDeliveryDate": "2026-05-04",
              "paymentMethod": "CASH_ON_DELIVERY",
              "items": [
                { "variantId": "%s", "quantity": 1, "isSubscription": false }
              ]
            }
            """.formatted(variantId);

        mockMvc.perform(post("/api/v1/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content(customerOrderBody))
            .andExpect(status().isUnauthorized());

        MvcResult createdRes = mockMvc.perform(post("/api/v1/orders")
                .cookie(custCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(customerOrderBody))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.deliveryStatus").value("PENDING"))
            .andReturn();

        String createdJson = createdRes.getResponse().getContentAsString();
        com.fasterxml.jackson.databind.JsonNode createdNode =
            com.fasterxml.jackson.databind.json.JsonMapper.builder().build().readTree(createdJson);
        String orderId = createdNode.get("id").asText();
        String orderNumber = createdNode.get("orderNumber").asText();
        String trackingToken = createdNode.get("trackingToken").asText();
        assertThat(trackingToken).isNotBlank();

        // Login SuperAdmin y Admin del tenant
        MvcResult superLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"superadmin@fodtech.cl\",\"password\":\"SuperAdminFodtech2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie superCookie = superLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        MvcResult adminLogin = mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"admin@patitascl.cl\",\"password\":\"AdminPatitas2026!\"}"))
            .andExpect(status().isOk())
            .andReturn();
        Cookie adminCookie = adminLogin.getResponse().getCookie(AuthCookieService.ACCESS_COOKIE_NAME);

        // 3. SuperAdmin desactiva autogestión -> ROLE_ADMIN recibe 403 en /api/v1/admin/**
        mockMvc.perform(patch("/api/v1/superadmin/tenants/" + patitasId)
                .cookie(superCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"allowClientAdmin\":false}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.allowClientAdmin").value(false));

        mockMvc.perform(get("/api/v1/admin/orders").cookie(adminCookie))
            .andExpect(status().isForbidden());

        // Reactivar autogestión -> ROLE_ADMIN vuelve a operar con 200
        mockMvc.perform(patch("/api/v1/superadmin/tenants/" + patitasId)
                .cookie(superCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"allowClientAdmin\":true}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.allowClientAdmin").value(true));

        // 4. Flujo completo de delivery y repartidor -> OUT_FOR_DELIVERY y seguimiento público
        String driverUpdate = """
            {
              "deliveryStatus": "OUT_FOR_DELIVERY",
              "driverName": "Juan Pérez",
              "driverPhone": "+56977771111",
              "deliveryNotes": "Portón azul, llamar al llegar"
            }
            """;

        mockMvc.perform(patch("/api/v1/admin/orders/" + orderId + "/delivery")
                .cookie(adminCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content(driverUpdate))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.deliveryStatus").value("OUT_FOR_DELIVERY"))
            .andExpect(jsonPath("$.orderStatus").value("OUT_FOR_DELIVERY"))
            .andExpect(jsonPath("$.driverName").value("Juan Pérez"))
            .andExpect(jsonPath("$.driverPhone").value("+56977771111"));

        // Sin token ni sesión -> 404 Not Found
        mockMvc.perform(get("/api/v1/orders/track/" + orderNumber))
            .andExpect(status().isNotFound());

        // Con trackingToken público válido -> 200 OK sin apellido ni teléfono del repartidor
        MvcResult publicTrackRes = mockMvc.perform(get("/api/v1/orders/track/" + orderNumber)
                .param("token", trackingToken))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.orderNumber").value(orderNumber))
            .andExpect(jsonPath("$.deliveryStatus").value("OUT_FOR_DELIVERY"))
            .andExpect(jsonPath("$.driverName").value("Juan"))
            .andExpect(jsonPath("$.deliveryNotes").value("Portón azul, llamar al llegar"))
            .andReturn();
        com.fasterxml.jackson.databind.JsonNode publicTrackNode =
            com.fasterxml.jackson.databind.json.JsonMapper.builder().build()
                .readTree(publicTrackRes.getResponse().getContentAsString());
        assertThat(publicTrackNode.get("driverPhone").isNull()).isTrue();

        // Con sesión autorizada (Admin) sin token -> 200 OK con datos completos del repartidor
        mockMvc.perform(get("/api/v1/orders/track/" + orderNumber)
                .cookie(adminCookie))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.driverName").value("Juan Pérez"))
            .andExpect(jsonPath("$.driverPhone").value("+56977771111"));

        // 5. Admin de tienda consulta y actualiza datos/contacto de su tienda
        mockMvc.perform(get("/api/v1/admin/store-settings").cookie(adminCookie))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.slug").value("patitas"));

        mockMvc.perform(patch("/api/v1/admin/store-settings")
                .cookie(adminCookie)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Patitas Renovado\",\"whatsappNumber\":\"+56999887766\",\"tagline\":\"Calidad Superior\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Patitas Renovado"))
            .andExpect(jsonPath("$.whatsappNumber").value("+56999887766"));
    }
}
