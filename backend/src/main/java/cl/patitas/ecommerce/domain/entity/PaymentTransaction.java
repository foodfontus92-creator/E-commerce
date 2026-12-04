package cl.patitas.ecommerce.domain.entity;

import cl.patitas.ecommerce.domain.enums.PaymentMethod;
import cl.patitas.ecommerce.domain.enums.PaymentStatus;
import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(
    name = "payment_transactions",
    indexes = {
        @Index(name = "idx_payments_order_id", columnList = "order_id"),
        @Index(name = "idx_payments_webpay_token", columnList = "webpay_token"),
        @Index(name = "idx_payments_status", columnList = "status")
    }
)
public class PaymentTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method", nullable = false, length = 30)
    private PaymentMethod paymentMethod;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    private PaymentStatus status = PaymentStatus.PENDING;

    @Column(name = "amount_clp", nullable = false)
    private Integer amountClp;

    @Column(name = "webpay_token", length = 255)
    private String webpayToken;

    @Column(name = "authorization_code", length = 60)
    private String authorizationCode;

    @Column(name = "payment_type_code", length = 20)
    private String paymentTypeCode;

    @Column(name = "installments_number")
    private Integer installmentsNumber;

    @Column(name = "card_number", length = 30)
    private String cardNumber;

    @Column(name = "transfer_receipt_url", length = 500)
    private String transferReceiptUrl;

    @Column(name = "wallet_provider", length = 40)
    private String walletProvider;

    @Column(name = "transaction_date")
    private OffsetDateTime transactionDate;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public Order getOrder() { return order; }
    public void setOrder(Order order) { this.order = order; }

    public PaymentMethod getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(PaymentMethod paymentMethod) { this.paymentMethod = paymentMethod; }

    public PaymentStatus getStatus() { return status; }
    public void setStatus(PaymentStatus status) { this.status = status; }

    public Integer getAmountClp() { return amountClp; }
    public void setAmountClp(Integer amountClp) { this.amountClp = amountClp; }

    public String getWebpayToken() { return webpayToken; }
    public void setWebpayToken(String webpayToken) { this.webpayToken = webpayToken; }

    public String getAuthorizationCode() { return authorizationCode; }
    public void setAuthorizationCode(String authorizationCode) { this.authorizationCode = authorizationCode; }

    public String getPaymentTypeCode() { return paymentTypeCode; }
    public void setPaymentTypeCode(String paymentTypeCode) { this.paymentTypeCode = paymentTypeCode; }

    public Integer getInstallmentsNumber() { return installmentsNumber; }
    public void setInstallmentsNumber(Integer installmentsNumber) { this.installmentsNumber = installmentsNumber; }

    public String getCardNumber() { return cardNumber; }
    public void setCardNumber(String cardNumber) { this.cardNumber = cardNumber; }

    public String getTransferReceiptUrl() { return transferReceiptUrl; }
    public void setTransferReceiptUrl(String transferReceiptUrl) { this.transferReceiptUrl = transferReceiptUrl; }

    public String getWalletProvider() { return walletProvider; }
    public void setWalletProvider(String walletProvider) { this.walletProvider = walletProvider; }

    public OffsetDateTime getTransactionDate() { return transactionDate; }
    public void setTransactionDate(OffsetDateTime transactionDate) { this.transactionDate = transactionDate; }

    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PaymentTransaction other)) return false;
        return id != null && Objects.equals(id, other.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
