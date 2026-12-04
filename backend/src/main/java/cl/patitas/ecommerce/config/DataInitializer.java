package cl.patitas.ecommerce.config;

import cl.patitas.ecommerce.domain.entity.Product;
import cl.patitas.ecommerce.domain.entity.ProductVariant;
import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.FoodType;
import cl.patitas.ecommerce.domain.enums.LifeStage;
import cl.patitas.ecommerce.domain.enums.PetType;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.repository.ProductRepository;
import cl.patitas.ecommerce.repository.TenantRepository;
import cl.patitas.ecommerce.repository.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Component
@Profile("!prod")
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true", matchIfMissing = false)
public class DataInitializer implements CommandLineRunner {

    private final TenantRepository tenantRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final PasswordEncoder passwordEncoder;

    public DataInitializer(
        TenantRepository tenantRepository,
        UserRepository userRepository,
        ProductRepository productRepository,
        PasswordEncoder passwordEncoder
    ) {
        this.tenantRepository = tenantRepository;
        this.userRepository = userRepository;
        this.productRepository = productRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(String... args) {
        Tenant patitasTenant = ensureDefaultTenant();
        seedUsers(patitasTenant.getId());
        seedProducts(patitasTenant.getId());
    }

    private Tenant ensureDefaultTenant() {
        return tenantRepository.findBySlugIgnoreCase("patitas")
            .orElseGet(() -> {
                Tenant t = new Tenant();
                t.setSlug("patitas");
                t.setName("Patitas Pet Shop");
                t.setWhatsappNumber("+56987654321");
                t.setPrimaryColor("#4A6B5D");
                t.setTagline("Nutrición Real · Chile");
                t.setAnnouncementBar("Despachos programados · Envío gratis sobre $45.000 CLP");
                t.setHeroTitle("Nutrición real y fresca directo a su plato");
                t.setHeroSubtitle("Alimento súper premium, dieta BARF congelada y snacks naturales para perros y gatos. Suscríbete mensualmente con hasta 15% de descuento y paga seguro con Webpay Plus.");
                t.setHeroImageUrl("https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&w=900&q=80");
                t.setActive(true);
                t.setPlan("PRO");
                t.setWebpayEnv("TEST");
                return tenantRepository.save(t);
            });
    }

    private void seedUsers(Long tenantId) {
        if (!userRepository.existsByTenantIdAndEmailIgnoreCase(tenantId, "admin@patitascl.cl")) {
            User admin = new User();
            admin.setTenantId(tenantId);
            admin.setFullName("Camila Rojas (Admin)");
            admin.setEmail("admin@patitascl.cl");
            admin.setPasswordHash(passwordEncoder.encode("AdminPatitas2026!"));
            admin.setPhoneWhatsapp("+56987654321");
            admin.setRole(Role.ROLE_ADMIN);
            admin.setAddress("Av. Providencia 1840, Local 4");
            admin.setCommune("Providencia");
            userRepository.save(admin);
        }

        if (!userRepository.existsByTenantIdAndEmailIgnoreCase(tenantId, "cliente@patitascl.cl")) {
            User customer = new User();
            customer.setTenantId(tenantId);
            customer.setFullName("Matías González");
            customer.setEmail("cliente@patitascl.cl");
            customer.setPasswordHash(passwordEncoder.encode("ClientePatitas2026!"));
            customer.setPhoneWhatsapp("+56961234567");
            customer.setRole(Role.ROLE_CUSTOMER);
            customer.setAddress("Av. Irarrázaval 3420, Depto 704");
            customer.setCommune("Ñuñoa");
            userRepository.save(customer);
        }

        if (userRepository.findFirstByEmailIgnoreCaseAndRole("superadmin@fodtech.cl", Role.ROLE_SUPER_ADMIN).isEmpty()) {
            User superAdmin = new User();
            superAdmin.setTenantId(tenantId);
            superAdmin.setFullName("Fodtech Platform SuperAdmin");
            superAdmin.setEmail("superadmin@fodtech.cl");
            superAdmin.setPasswordHash(passwordEncoder.encode("SuperAdminFodtech2026!"));
            superAdmin.setPhoneWhatsapp("+56987654321");
            superAdmin.setRole(Role.ROLE_SUPER_ADMIN);
            userRepository.save(superAdmin);
        }
    }

    private void seedProducts(Long tenantId) {
        if (productRepository.countByTenantId(tenantId) > 0) {
            return;
        }

        List<Product> catalog = List.of(
            buildProduct(
                tenantId,
                "Orijen Original Adulto Libre de Granos",
                "orijen-original-adulto",
                "Nutrición biológicamente apropiada con 85% ingredientes animales frescos de pollo, pavo y pescados silvestres. Ideal para mantener musculatura y pelaje brillante.",
                PetType.DOG, LifeStage.ADULT, FoodType.DRY, "Orijen",
                "https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=800&q=80",
                List.of(
                    variant("3.00", "ORI-DOG-3KG", 32990, 12, 24),
                    variant("10.00", "ORI-DOG-10KG", 84990, 15, 16),
                    variant("15.00", "ORI-DOG-15KG", 114990, 15, 10)
                )
            ),
            buildProduct(
                tenantId,
                "Acana Puppy & Junior Pollo y Pescado",
                "acana-puppy-junior",
                "Fórmula rica en proteínas y DHA natural para cachorros en crecimiento. Sin colorantes ni preservantes artificiales, con probióticos para digestión sensible.",
                PetType.DOG, LifeStage.PUPPY, FoodType.DRY, "Acana",
                "https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&w=800&q=80",
                List.of(
                    variant("3.00", "ACA-PUP-3KG", 27990, 10, 30),
                    variant("10.00", "ACA-PUP-10KG", 71990, 12, 18),
                    variant("15.00", "ACA-PUP-15KG", 98990, 15, 12)
                )
            ),
            buildProduct(
                tenantId,
                "Bravery Salmón Senior Razas Medianas y Grandes",
                "bravery-salmon-senior",
                "Alimento hipoalergénico monoproteico de salmón con condroitina y glucosamina para proteger articulaciones de perros mayores de 7 años.",
                PetType.DOG, LifeStage.SENIOR, FoodType.DRY, "Bravery",
                "https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?auto=format&fit=crop&w=800&q=80",
                List.of(
                    variant("3.00", "BRA-SEN-3KG", 24990, 10, 22),
                    variant("10.00", "BRA-SEN-10KG", 62990, 12, 15),
                    variant("15.00", "BRA-SEN-15KG", 82990, 15, 9)
                )
            ),
            buildProduct(
                tenantId,
                "Dieta BARF Natural Vacuno y Zapallo (Congelado)",
                "barf-vacuno-zapallo-perro",
                "Medallones crudos biológicamente equilibrados (70% carne magra de vacuno, 15% hueso carnoso molido, 15% vegetales chilenos). Despacho en cadena de frío.",
                PetType.DOG, LifeStage.ADULT, FoodType.BARF, "Nativa BARF",
                "https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=800&q=80",
                List.of(
                    variant("3.00", "BARF-VAC-3KG", 19990, 12, 28),
                    variant("10.00", "BARF-VAC-10KG", 54990, 15, 14)
                )
            ),
            buildProduct(
                tenantId,
                "N&D Prime Gato Adulto Pollo y Granada",
                "nd-prime-gato-pollo-granada",
                "Alimento súper premium italiano libre de cereales para gatos adultos y esterilizados. Controla pH urinario y reduce bolas de pelo.",
                PetType.CAT, LifeStage.ADULT, FoodType.DRY, "Farmina N&D",
                "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=800&q=80",
                List.of(
                    variant("1.50", "ND-CAT-1.5KG", 21990, 10, 35),
                    variant("5.00", "ND-CAT-5KG", 56990, 12, 20),
                    variant("10.00", "ND-CAT-10KG", 94990, 15, 11)
                )
            ),
            buildProduct(
                tenantId,
                "Royal Canin Kitten Instintivo en Salsa (Pack)",
                "royal-canin-kitten-humedo",
                "Sobres húmedos en trocitos tiernos formulados para gatitos de 4 a 12 meses. Favorece la hidratación diaria y refuerza defensas naturales.",
                PetType.CAT, LifeStage.PUPPY, FoodType.WET, "Royal Canin",
                "https://images.unsplash.com/photo-1573865526739-10659fec78a5?auto=format&fit=crop&w=800&q=80",
                List.of(
                    variant("1.00", "RC-KIT-1KG", 16990, 10, 40),
                    variant("3.00", "RC-KIT-3KG", 44990, 12, 18)
                )
            ),
            buildProduct(
                tenantId,
                "Leonardo Senior Pato y Chía Gato +10 Años",
                "leonardo-senior-gato-pato",
                "Receta alemana reducida en fósforo y sodio para cuidar la función renal de gatos senior, enriquecida con krill antártico y semillas de chía.",
                PetType.CAT, LifeStage.SENIOR, FoodType.DRY, "Leonardo",
                "https://images.unsplash.com/photo-1495360010541-f48722b34f7d?auto=format&fit=crop&w=800&q=80",
                List.of(
                    variant("1.80", "LEO-SEN-1.8KG", 23990, 10, 26),
                    variant("7.50", "LEO-SEN-7.5KG", 69990, 15, 13)
                )
            ),
            buildProduct(
                tenantId,
                "Snacks Liofilizados de Salmón Austral (Perro y Gato)",
                "snacks-liofilizados-salmon",
                "100% filete de salmón chileno liofilizado en cubos crocantes. Premio natural alto en Omega-3 sin harinas ni sal añadida.",
                PetType.CAT, LifeStage.ADULT, FoodType.SNACKS, "Patagonia Treats",
                "https://images.unsplash.com/photo-1543852786-1cf6624b9987?auto=format&fit=crop&w=800&q=80",
                List.of(
                    variant("0.20", "PAT-SNK-200G", 8990, 10, 50),
                    variant("0.50", "PAT-SNK-500G", 18990, 12, 30)
                )
            )
        );

        productRepository.saveAll(catalog);
    }

    private Product buildProduct(
        Long tenantId,
        String name,
        String slug,
        String description,
        PetType petType,
        LifeStage lifeStage,
        FoodType foodType,
        String brand,
        String imageUrl,
        List<ProductVariant> variants
    ) {
        Product p = new Product();
        p.setTenantId(tenantId);
        p.setName(name);
        p.setSlug(slug);
        p.setDescription(description);
        p.setPetType(petType);
        p.setLifeStage(lifeStage);
        p.setFoodType(foodType);
        p.setBrand(brand);
        p.setImageUrl(imageUrl);
        p.setActive(true);
        variants.forEach(p::addVariant);
        return p;
    }

    private ProductVariant variant(String weightKg, String sku, int priceClp, int discountPct, int stock) {
        ProductVariant v = new ProductVariant();
        v.setWeightKg(new BigDecimal(weightKg));
        v.setSku(sku);
        v.setPriceClp(priceClp);
        v.setSubscriptionDiscountPercent(discountPct);
        v.setStock(stock);
        return v;
    }
}
