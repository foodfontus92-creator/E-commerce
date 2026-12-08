package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.Coupon;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CouponRepository extends JpaRepository<Coupon, UUID> {
    List<Coupon> findAllByTenantIdOrderByCreatedAtDesc(Long tenantId);
    Optional<Coupon> findByIdAndTenantId(UUID id, Long tenantId);
    Optional<Coupon> findByTenantIdAndCodeIgnoreCase(Long tenantId, String code);
    boolean existsByTenantIdAndCodeIgnoreCase(Long tenantId, String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Coupon c where c.tenantId = :tenantId and upper(c.code) = upper(:code)")
    Optional<Coupon> findByTenantIdAndCodeIgnoreCaseForUpdate(
        @Param("tenantId") Long tenantId,
        @Param("code") String code
    );
}
