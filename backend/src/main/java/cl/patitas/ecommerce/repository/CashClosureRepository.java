package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.CashClosure;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CashClosureRepository extends JpaRepository<CashClosure, UUID> {

    boolean existsByTenantIdAndClosureDate(Long tenantId, LocalDate closureDate);

    Optional<CashClosure> findByIdAndTenantId(UUID id, Long tenantId);

    List<CashClosure> findAllByTenantIdOrderByClosureDateDescClosedAtDesc(Long tenantId);
}
