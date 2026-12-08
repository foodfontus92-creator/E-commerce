package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findTop100ByOrderByTimestampDesc();
    List<AuditLog> findTop100ByTenantIdOrderByTimestampDesc(Long tenantId);
    List<AuditLog> findTop100ByActionOrderByTimestampDesc(String action);
    List<AuditLog> findTop100ByTenantIdAndActionOrderByTimestampDesc(Long tenantId, String action);
}
