package cl.patitas.ecommerce.domain.entity;

import cl.patitas.ecommerce.domain.enums.DeliveryStatus;
import cl.patitas.ecommerce.domain.enums.DeliveryType;
import cl.patitas.ecommerce.domain.enums.OrderStatus;
import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.Fetch;
import org.hibernate.annotations.FetchMode;
import org.hibernate.annotations.UpdateTimestamp;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(
    name = "orders",
    uniqueConstraints = {
        @UniqueConstraint(name = "uq_orders_tenant_order_number", columnNames = {"tenant_id", "order_number"})
    },
    indexes = {
        @Index(name = "idx_orders_tenant_number", columnList = "tenant_id, order_number"),
        @Index(name = "idx_orders_tenant_user", columnList = "tenant_id, user_id"),
        @Index(name = "idx_orders_tenant_schedule", columnList = "tenant_id, delivery_type, scheduled_delivery_date, order_status")
    }
)
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "order_number", nullable = false, length = 40)
    private String orderNumber;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @Column(name = "customer_name", nullable = false, length = 150)
    private String customerName;

    @Column(name = "customer_email", nullable = false, length = 180)
    private String customerEmail;

    @Column(name = "customer_whatsapp", nullable = false, length = 20)
    private String customerWhatsapp;

    @Column(name = "shipping_address", length = 255)
    private String shippingAddress;

    @Column(name = "commune", length = 100)
    private String commune;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_type", nullable = false, length = 30)
    private DeliveryType deliveryType;

    @Column(name = "scheduled_delivery_date", nullable = false)
    private LocalDate scheduledDeliveryDate;

    @Column(name = "delivery_time_window", nullable = false, length = 40)
    private String deliveryTimeWindow;

    @Column(name = "subtotal_clp", nullable = false)
    private Integer subtotalClp;

    @Column(name = "shipping_cost_clp", nullable = false)
    private Integer shippingCostClp;

    @Column(name = "total_clp", nullable = false)
    private Integer totalClp;

    @Column(name = "coupon_code", length = 40)
    private String couponCode;

    @Column(name = "discount_clp", nullable = false)
    private Integer discountClp = 0;

    @Enumerated(EnumType.STRING)
    @Column(name = "order_status", nullable = false, length = 30)
    private OrderStatus orderStatus = OrderStatus.CREATED;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_status", nullable = false, length = 30)
    private DeliveryStatus deliveryStatus = DeliveryStatus.PENDING;

    @Column(name = "driver_name", length = 100)
    private String driverName;

    @Column(name = "driver_phone", length = 30)
    private String driverPhone;

    private static final SecureRandom DELIVERY_TOKEN_RANDOM = new SecureRandom();

    @Column(name = "delivery_notes", columnDefinition = "TEXT")
    private String deliveryNotes;

    @Column(name = "delivery_token", length = 64, unique = true)
    private String deliveryToken;

    @Column(name = "tracking_token", nullable = false, unique = true)
    private UUID trackingToken;

    @Column(name = "delivered_at")
    private OffsetDateTime deliveredAt;

    @Column(name = "delivery_confirmed_by", length = 120)
    private String deliveryConfirmedBy;

    @Column(name = "return_reason", columnDefinition = "TEXT")
    private String returnReason;

    @Column(name = "returned_at")
    private OffsetDateTime returnedAt;

    @Column(name = "restocked_on_return", nullable = false)
    private boolean restockedOnReturn = false;

    @Column(name = "guest_access_token_hash", length = 64)
    private String guestAccessTokenHash;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<OrderItem> items = new ArrayList<>();

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("createdAt DESC")
    @Fetch(FetchMode.SUBSELECT)
    private List<PaymentTransaction> paymentTransactions = new ArrayList<>();

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    void ensureDeliveryDefaults() {
        if (deliveryStatus == null) {
            deliveryStatus = DeliveryStatus.PENDING;
        }
        if (discountClp == null) {
            discountClp = 0;
        }
        if (deliveryToken == null || deliveryToken.isBlank()) {
            deliveryToken = generateSecureDeliveryToken();
        }
        if (trackingToken == null) {
            trackingToken = UUID.randomUUID();
        }
    }

    public static String generateSecureDeliveryToken() {
        byte[] bytes = new byte[16];
        DELIVERY_TOKEN_RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    public void addItem(OrderItem item) {
        items.add(item);
        item.setOrder(this);
    }

    public void removeItem(OrderItem item) {
        items.remove(item);
        item.setOrder(null);
    }

    public void addPaymentTransaction(PaymentTransaction tx) {
        paymentTransactions.add(tx);
        tx.setOrder(this);
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }

    public String getOrderNumber() { return orderNumber; }
    public void setOrderNumber(String orderNumber) { this.orderNumber = orderNumber; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }

    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }

    public String getCustomerWhatsapp() { return customerWhatsapp; }
    public void setCustomerWhatsapp(String customerWhatsapp) { this.customerWhatsapp = customerWhatsapp; }

    public String getShippingAddress() { return shippingAddress; }
    public void setShippingAddress(String shippingAddress) { this.shippingAddress = shippingAddress; }

    public String getCommune() { return commune; }
    public void setCommune(String commune) { this.commune = commune; }

    public DeliveryType getDeliveryType() { return deliveryType; }
    public void setDeliveryType(DeliveryType deliveryType) { this.deliveryType = deliveryType; }

    public LocalDate getScheduledDeliveryDate() { return scheduledDeliveryDate; }
    public void setScheduledDeliveryDate(LocalDate scheduledDeliveryDate) { this.scheduledDeliveryDate = scheduledDeliveryDate; }

    public String getDeliveryTimeWindow() { return deliveryTimeWindow; }
    public void setDeliveryTimeWindow(String deliveryTimeWindow) { this.deliveryTimeWindow = deliveryTimeWindow; }

    public Integer getSubtotalClp() { return subtotalClp; }
    public void setSubtotalClp(Integer subtotalClp) { this.subtotalClp = subtotalClp; }

    public Integer getShippingCostClp() { return shippingCostClp; }
    public void setShippingCostClp(Integer shippingCostClp) { this.shippingCostClp = shippingCostClp; }

    public Integer getTotalClp() { return totalClp; }
    public void setTotalClp(Integer totalClp) { this.totalClp = totalClp; }

    public String getCouponCode() { return couponCode; }
    public void setCouponCode(String couponCode) { this.couponCode = couponCode; }

    public Integer getDiscountClp() { return discountClp; }
    public void setDiscountClp(Integer discountClp) { this.discountClp = discountClp; }

    public OrderStatus getOrderStatus() { return orderStatus; }
    public void setOrderStatus(OrderStatus orderStatus) { this.orderStatus = orderStatus; }

    public DeliveryStatus getDeliveryStatus() { return deliveryStatus; }
    public void setDeliveryStatus(DeliveryStatus deliveryStatus) { this.deliveryStatus = deliveryStatus; }

    public String getDriverName() { return driverName; }
    public void setDriverName(String driverName) { this.driverName = driverName; }

    public String getDriverPhone() { return driverPhone; }
    public void setDriverPhone(String driverPhone) { this.driverPhone = driverPhone; }

    public String getDeliveryNotes() { return deliveryNotes; }
    public void setDeliveryNotes(String deliveryNotes) { this.deliveryNotes = deliveryNotes; }

    public String getDeliveryToken() { return deliveryToken; }
    public void setDeliveryToken(String deliveryToken) { this.deliveryToken = deliveryToken; }

    public UUID getTrackingToken() { return trackingToken; }
    public void setTrackingToken(UUID trackingToken) { this.trackingToken = trackingToken; }

    public OffsetDateTime getDeliveredAt() { return deliveredAt; }
    public void setDeliveredAt(OffsetDateTime deliveredAt) { this.deliveredAt = deliveredAt; }

    public String getDeliveryConfirmedBy() { return deliveryConfirmedBy; }
    public void setDeliveryConfirmedBy(String deliveryConfirmedBy) { this.deliveryConfirmedBy = deliveryConfirmedBy; }

    public String getReturnReason() { return returnReason; }
    public void setReturnReason(String returnReason) { this.returnReason = returnReason; }

    public OffsetDateTime getReturnedAt() { return returnedAt; }
    public void setReturnedAt(OffsetDateTime returnedAt) { this.returnedAt = returnedAt; }

    public boolean isRestockedOnReturn() { return restockedOnReturn; }
    public void setRestockedOnReturn(boolean restockedOnReturn) { this.restockedOnReturn = restockedOnReturn; }

    public String getGuestAccessTokenHash() { return guestAccessTokenHash; }
    public void setGuestAccessTokenHash(String guestAccessTokenHash) { this.guestAccessTokenHash = guestAccessTokenHash; }

    public List<OrderItem> getItems() { return items; }
    public void setItems(List<OrderItem> items) { this.items = items; }

    public List<PaymentTransaction> getPaymentTransactions() { return paymentTransactions; }
    public void setPaymentTransactions(List<PaymentTransaction> paymentTransactions) {
        this.paymentTransactions = paymentTransactions;
    }

    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Order other)) return false;
        return id != null && Objects.equals(id, other.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
