package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.Category;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CategoryRepository extends JpaRepository<Category, UUID> {
    List<Category> findAllByTenantIdOrderByNameAsc(Long tenantId);
    List<Category> findAllByTenantIdAndActiveTrueOrderByNameAsc(Long tenantId);
    Optional<Category> findByIdAndTenantId(UUID id, Long tenantId);
    boolean existsByTenantIdAndSlug(Long tenantId, String slug);
}
