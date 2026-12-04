package cl.patitas.ecommerce.repository;

import cl.patitas.ecommerce.domain.entity.Order;
import cl.patitas.ecommerce.domain.enums.DeliveryType;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderRepository extends JpaRepository<Order, UUID> {

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    Optional<Order> findByOrderNumber(String orderNumber);

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    @Query("select o from Order o where o.id = :id")
    Optional<Order> findDetailedById(@Param("id") UUID id);

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    List<Order> findByUserIdOrderByCreatedAtDesc(UUID userId);

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    List<Order> findAllByOrderByCreatedAtDesc();

    long countByDeliveryTypeAndScheduledDeliveryDateAndOrderStatusNot(
        DeliveryType deliveryType,
        LocalDate scheduledDeliveryDate,
        OrderStatus excludedStatus
    );

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    @Query("""
        select o from Order o
        where o.deliveryType = cl.patitas.ecommerce.domain.enums.DeliveryType.DELIVERY
          and o.orderStatus <> cl.patitas.ecommerce.domain.enums.OrderStatus.CANCELLED
          and o.scheduledDeliveryDate between :fromDate and :toDate
        order by o.scheduledDeliveryDate asc, o.commune asc, o.createdAt asc
    """)
    List<Order> findDeliveryOrdersInRange(
        @Param("fromDate") LocalDate fromDate,
        @Param("toDate") LocalDate toDate
    );
}
