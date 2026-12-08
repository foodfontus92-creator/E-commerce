package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.Product;
import cl.patitas.ecommerce.domain.enums.FoodType;
import cl.patitas.ecommerce.domain.enums.LifeStage;
import cl.patitas.ecommerce.domain.enums.PetType;
import cl.patitas.ecommerce.dto.ProductDtos.ProductResponse;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.ProductRepository;
import cl.patitas.ecommerce.security.TenantContext;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class ProductService {

    private final ProductRepository productRepository;
    private final DtoMapper dtoMapper;

    public ProductService(ProductRepository productRepository, DtoMapper dtoMapper) {
        this.productRepository = productRepository;
        this.dtoMapper = dtoMapper;
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> listActiveProducts(
        PetType petType,
        LifeStage lifeStage,
        FoodType foodType,
        String brand,
        String search
    ) {
        return listActiveProducts(petType, lifeStage, foodType, brand, search, null);
    }

    @Transactional(readOnly = true)
    public List<ProductResponse> listActiveProducts(
        PetType petType,
        LifeStage lifeStage,
        FoodType foodType,
        String brand,
        String search,
        UUID categoryId
    ) {
        Long tenantId = TenantContext.requireTenantId();

        Specification<Product> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("tenantId"), tenantId));
            predicates.add(cb.isTrue(root.get("active")));

            if (petType != null) {
                predicates.add(cb.equal(root.get("petType"), petType));
            }
            if (lifeStage != null) {
                predicates.add(cb.equal(root.get("lifeStage"), lifeStage));
            }
            if (foodType != null) {
                predicates.add(cb.equal(root.get("foodType"), foodType));
            }
            if (categoryId != null) {
                predicates.add(cb.equal(root.get("category").get("id"), categoryId));
            }
            if (brand != null && !brand.isBlank()) {
                predicates.add(cb.equal(cb.lower(root.get("brand")), brand.trim().toLowerCase(Locale.ROOT)));
            }
            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                    cb.like(cb.lower(root.get("name")), pattern),
                    cb.like(cb.lower(root.get("brand")), pattern),
                    cb.like(cb.lower(root.get("description")), pattern)
                ));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };

        return productRepository.findAll(spec, Sort.by(Sort.Direction.ASC, "name")).stream()
            .map(dtoMapper::toProductResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public ProductResponse getBySlug(String slug) {
        Long tenantId = TenantContext.requireTenantId();
        Product product = productRepository.findByTenantIdAndSlug(tenantId, slug)
            .filter(Product::isActive)
            .orElseThrow(() -> new ResourceNotFoundException("Producto no encontrado: " + slug));
        return dtoMapper.toProductResponse(product);
    }
}
