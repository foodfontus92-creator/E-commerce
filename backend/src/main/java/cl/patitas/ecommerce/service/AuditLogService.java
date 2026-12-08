package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.AuditLog;
import cl.patitas.ecommerce.dto.AdminDtos.AuditLogResponse;
import cl.patitas.ecommerce.repository.AuditLogRepository;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;
    private final Clock clock;

    public AuditLogService(AuditLogRepository auditLogRepository, Clock clock) {
        this.auditLogRepository = auditLogRepository;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(
        Long tenantId,
        String actorEmail,
        String action,
        String targetEntity,
        String targetId,
        String details,
        String ipAddress
    ) {
        AuditLog entry = new AuditLog();
        entry.setTenantId(tenantId);
        entry.setActorEmail(truncate(actorEmail, 180));
        entry.setAction(truncate(action, 60));
        entry.setTargetEntity(truncate(targetEntity, 60));
        entry.setTargetId(truncate(targetId, 120));
        entry.setDetails(details);
        entry.setIpAddress(truncate(ipAddress != null && !ipAddress.isBlank() ? ipAddress : "system", 64));
        entry.setTimestamp(OffsetDateTime.now(clock));
        auditLogRepository.save(entry);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordCurrentRequest(
        Long tenantId,
        String actorEmail,
        String action,
        String targetEntity,
        String targetId,
        String details
    ) {
        record(tenantId, actorEmail, action, targetEntity, targetId, details, resolveCurrentIp());
    }

    @Transactional(readOnly = true)
    public List<AuditLogResponse> listRecentLogs(Long tenantId, String action) {
        String cleanAction = (action != null && !action.isBlank()) ? action.trim().toUpperCase() : null;
        List<AuditLog> logs;
        if (tenantId != null && cleanAction != null) {
            logs = auditLogRepository.findTop100ByTenantIdAndActionOrderByTimestampDesc(tenantId, cleanAction);
        } else if (tenantId != null) {
            logs = auditLogRepository.findTop100ByTenantIdOrderByTimestampDesc(tenantId);
        } else if (cleanAction != null) {
            logs = auditLogRepository.findTop100ByActionOrderByTimestampDesc(cleanAction);
        } else {
            logs = auditLogRepository.findTop100ByOrderByTimestampDesc();
        }
        return logs.stream()
            .map(l -> new AuditLogResponse(
                l.getId(),
                l.getTenantId(),
                l.getActorEmail(),
                l.getAction(),
                l.getTargetEntity(),
                l.getTargetId(),
                l.getDetails(),
                l.getIpAddress(),
                l.getTimestamp()
            ))
            .toList();
    }

    public String resolveCurrentIp() {
        var attrs = RequestContextHolder.getRequestAttributes();
        if (attrs instanceof ServletRequestAttributes servletAttrs) {
            HttpServletRequest request = servletAttrs.getRequest();
            String forwarded = request.getHeader("X-Forwarded-For");
            if (forwarded != null && !forwarded.isBlank()) {
                return forwarded.split(",")[0].trim();
            }
            return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
        }
        return "system";
    }

    private String truncate(String val, int max) {
        if (val == null) return null;
        return val.length() <= max ? val : val.substring(0, max);
    }
}
