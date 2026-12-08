package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.Role;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByTenantIdAndEmailIgnoreCase(Long tenantId, String email);
    boolean existsByTenantIdAndEmailIgnoreCase(Long tenantId, String email);
    Optional<User> findFirstByEmailIgnoreCaseAndRole(String email, Role role);
    Optional<User> findFirstByTenantIdAndRoleOrderByCreatedAtAsc(Long tenantId, Role role);
    Optional<User> findByIdAndTenantId(UUID id, Long tenantId);
    List<User> findAllByTenantIdOrderByCreatedAtDesc(Long tenantId);
}
