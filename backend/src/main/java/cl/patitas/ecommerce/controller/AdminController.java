package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.AdminDtos.DispatchRouteResponse;
import cl.patitas.ecommerce.dto.AdminDtos.StoreSettingsResponse;
import cl.patitas.ecommerce.dto.AdminDtos.UpdateOrderDeliveryRequest;
import cl.patitas.ecommerce.dto.AdminDtos.UpdateOrderStatusRequest;
import cl.patitas.ecommerce.dto.AdminDtos.UpdateStoreSettingsRequest;
import cl.patitas.ecommerce.dto.OrderDtos.OrderResponse;
import cl.patitas.ecommerce.dto.ProductDtos.*;
import cl.patitas.ecommerce.service.AdminDispatchService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminDispatchService adminDispatchService;

    public AdminController(AdminDispatchService adminDispatchService) {
        this.adminDispatchService = adminDispatchService;
    }

    @GetMapping("/products")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<ProductResponse>> listAllProducts() {
        return ResponseEntity.ok(adminDispatchService.listAllProducts());
    }

    @PostMapping("/products")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductResponse> createProduct(@Valid @RequestBody ProductUpsertRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminDispatchService.createProduct(request));
    }

    @PutMapping("/products/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductResponse> updateProduct(
        @PathVariable UUID id,
        @Valid @RequestBody ProductUpsertRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.updateProduct(id, request));
    }

    @DeleteMapping("/products/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteProduct(@PathVariable UUID id) {
        adminDispatchService.deleteProduct(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/products/{id}/variants")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductVariantResponse> addVariant(
        @PathVariable UUID id,
        @Valid @RequestBody VariantUpsertRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminDispatchService.addVariant(id, request));
    }

    @PutMapping("/variants/{variantId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductVariantResponse> updateVariant(
        @PathVariable UUID variantId,
        @Valid @RequestBody VariantUpsertRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.updateVariant(variantId, request));
    }

    @GetMapping("/orders")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<OrderResponse>> listAllOrders() {
        return ResponseEntity.ok(adminDispatchService.listAllOrders());
    }

    @PatchMapping("/orders/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<OrderResponse> updateOrderStatus(
        @PathVariable UUID id,
        @Valid @RequestBody UpdateOrderStatusRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.updateOrderStatus(id, request));
    }

    @PatchMapping("/orders/{id}/delivery")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<OrderResponse> updateOrderDelivery(
        @PathVariable UUID id,
        @Valid @RequestBody UpdateOrderDeliveryRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.updateOrderDelivery(id, request));
    }

    @PostMapping("/orders/{id}/approve-transfer")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<OrderResponse> approveBankTransfer(@PathVariable UUID id) {
        return ResponseEntity.ok(adminDispatchService.approveBankTransfer(id));
    }

    @PostMapping("/orders/{id}/reject-transfer")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<OrderResponse> rejectBankTransfer(@PathVariable UUID id) {
        return ResponseEntity.ok(adminDispatchService.rejectBankTransfer(id));
    }

    @GetMapping("/dispatch-routes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DispatchRouteResponse> getDispatchRoutes(
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        return ResponseEntity.ok(adminDispatchService.generateDispatchRoutes(from, to));
    }

    @GetMapping("/store-settings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StoreSettingsResponse> getStoreSettings() {
        return ResponseEntity.ok(adminDispatchService.getStoreSettings());
    }

    @PatchMapping("/store-settings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StoreSettingsResponse> updateStoreSettings(
        @Valid @RequestBody UpdateStoreSettingsRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.updateStoreSettings(request));
    }
}
