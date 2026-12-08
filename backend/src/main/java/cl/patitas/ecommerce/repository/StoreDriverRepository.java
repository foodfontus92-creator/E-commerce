package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.StoreDriver;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface StoreDriverRepository extends JpaRepository<StoreDriver, UUID> {

    List<StoreDriver> findAllByTenantIdOrderByActiveDescNameAsc(Long tenantId);

    Optional<StoreDriver> findByIdAndTenantId(UUID id, Long tenantId);
}
