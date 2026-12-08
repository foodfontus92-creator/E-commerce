package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.TenantDtos.PlatformDemoTenantResponse;
import cl.patitas.ecommerce.service.TenantService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/platform")
public class PlatformController {

    private final TenantService tenantService;

    public PlatformController(TenantService tenantService) {
        this.tenantService = tenantService;
    }

    @GetMapping("/demos")
    public ResponseEntity<List<PlatformDemoTenantResponse>> listPublicDemos() {
        return ResponseEntity.ok(tenantService.listPublicDemoTenants());
    }
}
