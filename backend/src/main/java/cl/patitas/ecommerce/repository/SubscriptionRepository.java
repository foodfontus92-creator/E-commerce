package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.Subscription;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionRepository extends JpaRepository<Subscription, UUID> {
    @EntityGraph(attributePaths = {"variant", "variant.product"})
    List<Subscription> findByTenantIdAndUserIdOrderByCreatedAtDesc(Long tenantId, UUID userId);

    Optional<Subscription> findByIdAndTenantId(UUID id, Long tenantId);

    boolean existsByVariantProductId(UUID productId);
}
