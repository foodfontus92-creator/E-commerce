package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.CatalogTag;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CatalogTagRepository extends JpaRepository<CatalogTag, UUID> {

    List<CatalogTag> findAllByTenantIdOrderByGroupNameAscNameAsc(Long tenantId);

    List<CatalogTag> findAllByTenantIdAndActiveTrueOrderByGroupNameAscNameAsc(Long tenantId);

    List<CatalogTag> findAllByTenantIdAndIdIn(Long tenantId, List<UUID> ids);

    Optional<CatalogTag> findByIdAndTenantId(UUID id, Long tenantId);

    boolean existsByTenantIdAndSlug(Long tenantId, String slug);
}