package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.TenantPayment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TenantPaymentRepository extends JpaRepository<TenantPayment, Long> {
    List<TenantPayment> findByTenantIdOrderByRecordedAtDesc(Long tenantId);
}
