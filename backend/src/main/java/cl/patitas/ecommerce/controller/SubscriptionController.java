package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.SubscriptionDtos.SubscriptionResponse;
import cl.patitas.ecommerce.dto.SubscriptionDtos.UpdateSubscriptionRequest;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.service.SubscriptionService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/subscriptions")
public class SubscriptionController {

    private final SubscriptionService subscriptionService;

    public SubscriptionController(SubscriptionService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    @GetMapping
    public ResponseEntity<List<SubscriptionResponse>> mySubscriptions(@AuthenticationPrincipal SecurityUser currentUser) {
        return ResponseEntity.ok(subscriptionService.getMySubscriptions(currentUser.getId()));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<SubscriptionResponse> updateSubscription(
        @PathVariable UUID id,
        @AuthenticationPrincipal SecurityUser currentUser,
        @Valid @RequestBody UpdateSubscriptionRequest request
    ) {
        return ResponseEntity.ok(subscriptionService.updateSubscription(id, currentUser, request));
    }
}
