package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.TenantDtos.StorefrontConfigResponse;
import cl.patitas.ecommerce.service.TenantService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class StorefrontController {

    private final TenantService tenantService;

    public StorefrontController(TenantService tenantService) {
        this.tenantService = tenantService;
    }

    @GetMapping({"/storefront/config", "/public/tenant"})
    public ResponseEntity<StorefrontConfigResponse> getConfig() {
        return ResponseEntity.ok(tenantService.getActiveStorefrontConfig());
    }
}
