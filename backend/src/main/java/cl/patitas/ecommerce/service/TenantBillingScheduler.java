package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.Tenant;
import cl.patitas.ecommerce.repository.TenantRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;

@Service
public class TenantBillingScheduler {

    private static final Logger log = LoggerFactory.getLogger(TenantBillingScheduler.class);

    private final TenantRepository tenantRepository;
    private final Clock clock;

    public TenantBillingScheduler(TenantRepository tenantRepository, Clock clock) {
        this.tenantRepository = tenantRepository;
        this.clock = clock;
    }

    @Scheduled(cron = "0 0 3 * * *", zone = "America/Santiago")
    @Transactional
    public int suspendOverdueTenants() {
        LocalDate today = LocalDate.now(clock);
        List<Tenant> activeTenants = tenantRepository.findAllByActiveTrue();
        int suspendedCount = 0;

        for (Tenant tenant : activeTenants) {
            LocalDate dueDate = tenant.getNextBillingDate();
            if (dueDate == null) {
                continue;
            }
            int graceDays = tenant.getGraceDays() != null ? Math.max(0, tenant.getGraceDays()) : 3;
            LocalDate deadline = dueDate.plusDays(graceDays);
            if (deadline.isBefore(today)) {
                tenant.setBillingStatus("OVERDUE");
                tenant.setActive(false);
                tenantRepository.save(tenant);
                suspendedCount++;
                log.warn(
                    "Tenant '{}' (id={}) suspendido automáticamente por mora: vencimiento={} gracia={} días.",
                    tenant.getSlug(),
                    tenant.getId(),
                    dueDate,
                    graceDays
                );
            }
        }

        return suspendedCount;
    }
}
