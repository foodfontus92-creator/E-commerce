package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.AdminDtos.AuditLogResponse;
import cl.patitas.ecommerce.dto.TenantDtos.*;
import cl.patitas.ecommerce.service.AuditLogService;
import cl.patitas.ecommerce.service.TenantService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/superadmin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class SuperAdminTenantController {

    private final TenantService tenantService;
    private final AuditLogService auditLogService;

    public SuperAdminTenantController(TenantService tenantService, AuditLogService auditLogService) {
        this.tenantService = tenantService;
        this.auditLogService = auditLogService;
    }

    @GetMapping("/metrics")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<PlatformMetricsResponse> getPlatformMetrics() {
        return ResponseEntity.ok(tenantService.getPlatformMetrics());
    }

    @GetMapping("/tenants")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<List<TenantSummaryResponse>> listTenants() {
        return ResponseEntity.ok(tenantService.listAllTenants());
    }

    @PostMapping("/tenants")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<TenantSummaryResponse> createTenant(@Valid @RequestBody CreateTenantRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(tenantService.createTenantWithAdmin(request));
    }

    @PatchMapping("/tenants/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<TenantSummaryResponse> updateTenant(
        @PathVariable Long id,
        @Valid @RequestBody UpdateTenantRequest request
    ) {
        return ResponseEntity.ok(tenantService.updateTenant(id, request));
    }

    @PatchMapping("/tenants/{id}/status")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<TenantSummaryResponse> updateTenantStatus(
        @PathVariable Long id,
        @Valid @RequestBody UpdateTenantStatusRequest request
    ) {
        return ResponseEntity.ok(tenantService.updateTenantStatus(id, request.active()));
    }

    @PatchMapping("/tenants/{id}/admin-password")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<AdminPasswordResetResponse> resetTenantAdminPassword(
        @PathVariable Long id,
        @Valid @RequestBody ResetAdminPasswordRequest request
    ) {
        return ResponseEntity.ok(tenantService.resetTenantAdminPassword(id, request.newPassword()));
    }

    @PostMapping("/tenants/{id}/payments")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<TenantPaymentResponse> recordTenantPayment(
        @PathVariable Long id,
        @Valid @RequestBody RecordTenantPaymentRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(tenantService.recordTenantPayment(id, request));
    }

    @GetMapping("/tenants/{id}/payments")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<List<TenantPaymentResponse>> listTenantPayments(@PathVariable Long id) {
        return ResponseEntity.ok(tenantService.listTenantPayments(id));
    }

    @GetMapping("/audit-logs")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<List<AuditLogResponse>> listAuditLogs(
        @RequestParam(required = false) Long tenantId,
        @RequestParam(required = false) String action
    ) {
        return ResponseEntity.ok(auditLogService.listRecentLogs(tenantId, action));
    }
}
