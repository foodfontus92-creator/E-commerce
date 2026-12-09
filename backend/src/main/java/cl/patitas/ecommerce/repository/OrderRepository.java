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
    Optional<Order> findByTenantIdAndOrderNumber(Long tenantId, String orderNumber);

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    Optional<Order> findByTenantIdAndDeliveryToken(Long tenantId, String deliveryToken);

    @Query("select count(oi) > 0 from OrderItem oi where oi.variant.product.id = :productId")
    boolean existsOrderItemsForProduct(@Param("productId") UUID productId);

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    @Query("select o from Order o where o.id = :id")
    Optional<Order> findDetailedById(@Param("id") UUID id);

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    @Query("select o from Order o where o.id = :id and o.tenantId = :tenantId")
    Optional<Order> findDetailedByIdAndTenantId(@Param("id") UUID id, @Param("tenantId") Long tenantId);

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    List<Order> findByTenantIdAndUserIdOrderByCreatedAtDesc(Long tenantId, UUID userId);

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    List<Order> findAllByTenantIdOrderByCreatedAtDesc(Long tenantId);

    long countByTenantIdAndDeliveryTypeAndScheduledDeliveryDateAndOrderStatusNot(
        Long tenantId,
        DeliveryType deliveryType,
        LocalDate scheduledDeliveryDate,
        OrderStatus excludedStatus
    );

    @EntityGraph(attributePaths = {"items", "items.variant", "items.variant.product"})
    @Query("""
        select o from Order o
        where o.tenantId = :tenantId
          and o.deliveryType = cl.patitas.ecommerce.domain.enums.DeliveryType.DELIVERY
          and o.orderStatus <> cl.patitas.ecommerce.domain.enums.OrderStatus.CANCELLED
          and o.orderStatus <> cl.patitas.ecommerce.domain.enums.OrderStatus.REFUNDED
          and o.scheduledDeliveryDate between :fromDate and :toDate
        order by o.scheduledDeliveryDate asc, o.commune asc, o.createdAt asc
    """)
    List<Order> findDeliveryOrdersInRange(
        @Param("tenantId") Long tenantId,
        @Param("fromDate") LocalDate fromDate,
        @Param("toDate") LocalDate toDate
    );

    long countByTenantId(Long tenantId);

    @Query("select o.tenantId, count(o) from Order o group by o.tenantId")
    List<Object[]> countOrdersGroupedByTenant();

    @Query("""
        select coalesce(sum(o.totalClp), 0)
        from Order o
        where o.orderStatus <> cl.patitas.ecommerce.domain.enums.OrderStatus.CANCELLED
          and o.orderStatus <> cl.patitas.ecommerce.domain.enums.OrderStatus.REFUNDED
          and (
            o.orderStatus in (
              cl.patitas.ecommerce.domain.enums.OrderStatus.CONFIRMED,
              cl.patitas.ecommerce.domain.enums.OrderStatus.PREPARING,
              cl.patitas.ecommerce.domain.enums.OrderStatus.OUT_FOR_DELIVERY,
              cl.patitas.ecommerce.domain.enums.OrderStatus.DELIVERED
            )
            or exists (
              select 1 from PaymentTransaction pt
              where pt.order = o
                and pt.status = cl.patitas.ecommerce.domain.enums.PaymentStatus.APPROVED
            )
          )
    """)
    Long sumGrossRevenueClp();
}
