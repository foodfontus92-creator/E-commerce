package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.PaymentTransaction;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, UUID> {
    Optional<PaymentTransaction> findByWebpayToken(String webpayToken);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from PaymentTransaction t where t.webpayToken = :token")
    Optional<PaymentTransaction> findByWebpayTokenForUpdate(@Param("token") String token);

    Optional<PaymentTransaction> findTopByOrderIdOrderByCreatedAtDesc(UUID orderId);
}
