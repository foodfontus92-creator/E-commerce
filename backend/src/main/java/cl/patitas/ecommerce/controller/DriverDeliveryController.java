package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.OrderDtos.ConfirmDriverDeliveryRequest;
import cl.patitas.ecommerce.dto.OrderDtos.DriverDeliveryInfoResponse;
import cl.patitas.ecommerce.service.AdminDispatchService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/delivery")
public class DriverDeliveryController {

    private final AdminDispatchService adminDispatchService;

    public DriverDeliveryController(AdminDispatchService adminDispatchService) {
        this.adminDispatchService = adminDispatchService;
    }

    @GetMapping("/{token}")
    public ResponseEntity<DriverDeliveryInfoResponse> getByToken(@PathVariable String token) {
        return ResponseEntity.ok(adminDispatchService.getDriverDeliveryByToken(token));
    }

    @PostMapping("/{token}/confirm")
    public ResponseEntity<DriverDeliveryInfoResponse> confirmDelivery(
        @PathVariable String token,
        @RequestBody(required = false) @Valid ConfirmDriverDeliveryRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.confirmDriverDelivery(token, request));
    }
}
