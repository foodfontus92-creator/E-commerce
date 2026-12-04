package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.Tenant;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TenantRepository extends JpaRepository<Tenant, Long> {
    Optional<Tenant> findBySlugIgnoreCase(String slug);
    Optional<Tenant> findByCustomDomainIgnoreCase(String customDomain);
    boolean existsBySlugIgnoreCase(String slug);
    boolean existsByCustomDomainIgnoreCase(String customDomain);
    List<Tenant> findAllByOrderByIdAsc();
    List<Tenant> findAllByActiveTrue();
}
