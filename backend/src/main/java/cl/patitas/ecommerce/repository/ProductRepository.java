package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.CatalogTag;
import cl.patitas.ecommerce.domain.entity.Product;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.lang.Nullable;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductRepository extends JpaRepository<Product, UUID>, JpaSpecificationExecutor<Product> {

    @Override
    @EntityGraph(attributePaths = {"variants", "tags"})
    List<Product> findAll(@Nullable Specification<Product> spec, Sort sort);

    @EntityGraph(attributePaths = {"variants", "tags"})
    List<Product> findAllByTenantIdOrderByNameAsc(Long tenantId);

    @EntityGraph(attributePaths = {"variants", "tags"})
    Optional<Product> findByTenantIdAndSlug(Long tenantId, String slug);

    @EntityGraph(attributePaths = {"variants", "tags"})
    Optional<Product> findWithVariantsByIdAndTenantId(UUID id, Long tenantId);
    boolean existsByTenantIdAndSlug(Long tenantId, String slug);

    long countByTenantId(Long tenantId);

    @Query("select p.tenantId, count(p) from Product p group by p.tenantId")
    List<Object[]> countProductsGroupedByTenant();


}
