package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.DeliveryDtos.DeliverySlotsResponse;
import cl.patitas.ecommerce.service.DeliverySlotService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/delivery-slots")
public class DeliverySlotController {

    private final DeliverySlotService deliverySlotService;

    public DeliverySlotController(DeliverySlotService deliverySlotService) {
        this.deliverySlotService = deliverySlotService;
    }

    @GetMapping
    public ResponseEntity<DeliverySlotsResponse> getAvailableSlots() {
        return ResponseEntity.ok(deliverySlotService.getAvailableSlots());
    }
}
