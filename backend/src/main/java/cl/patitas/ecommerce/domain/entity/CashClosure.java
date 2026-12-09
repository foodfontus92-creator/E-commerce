package cl.patitas.ecommerce.domain.entity;

import jakarta.persistence.*;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(
    name = "cash_closures",
    uniqueConstraints = {
        @UniqueConstraint(name = "uq_cash_closures_tenant_date", columnNames = {"tenant_id", "closure_date"})
    },
    indexes = {
        @Index(name = "idx_cash_closures_tenant_date", columnList = "tenant_id, closure_date")
    }
)
public class CashClosure {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private Long tenantId;

    @Column(name = "closure_date", nullable = false)
    private LocalDate closureDate;

    @Column(name = "period_start", nullable = false)
    private OffsetDateTime periodStart;

    @Column(name = "period_end", nullable = false)
    private OffsetDateTime periodEnd;

    @Column(name = "total_sales", nullable = false)
    private long totalSales = 0L;

    @Column(name = "total_returns", nullable = false)
    private long totalReturns = 0L;

    @Column(name = "net_total", nullable = false)
    private long netTotal = 0L;

    @Column(name = "orders_count", nullable = false)
    private int ordersCount = 0;

    @Column(name = "breakdown_json", nullable = false, columnDefinition = "TEXT")
    private String breakdownJson = "{}";

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "closed_by_user_id")
    private UUID closedByUserId;

    @Column(name = "closed_by_email", length = 180)
    private String closedByEmail;

    @Column(name = "closed_at", nullable = false)
    private OffsetDateTime closedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public Long getTenantId() { return tenantId; }
    public void setTenantId(Long tenantId) { this.tenantId = tenantId; }

    public LocalDate getClosureDate() { return closureDate; }
    public void setClosureDate(LocalDate closureDate) { this.closureDate = closureDate; }

    public OffsetDateTime getPeriodStart() { return periodStart; }
    public void setPeriodStart(OffsetDateTime periodStart) { this.periodStart = periodStart; }

    public OffsetDateTime getPeriodEnd() { return periodEnd; }
    public void setPeriodEnd(OffsetDateTime periodEnd) { this.periodEnd = periodEnd; }

    public long getTotalSales() { return totalSales; }
    public void setTotalSales(long totalSales) { this.totalSales = totalSales; }

    public long getTotalReturns() { return totalReturns; }
    public void setTotalReturns(long totalReturns) { this.totalReturns = totalReturns; }

    public long getNetTotal() { return netTotal; }
    public void setNetTotal(long netTotal) { this.netTotal = netTotal; }

    public int getOrdersCount() { return ordersCount; }
    public void setOrdersCount(int ordersCount) { this.ordersCount = ordersCount; }

    public String getBreakdownJson() { return breakdownJson; }
    public void setBreakdownJson(String breakdownJson) { this.breakdownJson = breakdownJson; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public UUID getClosedByUserId() { return closedByUserId; }
    public void setClosedByUserId(UUID closedByUserId) { this.closedByUserId = closedByUserId; }

    public String getClosedByEmail() { return closedByEmail; }
    public void setClosedByEmail(String closedByEmail) { this.closedByEmail = closedByEmail; }

    public OffsetDateTime getClosedAt() { return closedAt; }
    public void setClosedAt(OffsetDateTime closedAt) { this.closedAt = closedAt; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof CashClosure other)) return false;
        return id != null && Objects.equals(id, other.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
