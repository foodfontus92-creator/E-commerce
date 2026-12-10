package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.AdminDtos.*;
import cl.patitas.ecommerce.dto.OrderDtos.OrderResponse;
import cl.patitas.ecommerce.dto.ProductDtos.*;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.service.AdminDispatchService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin")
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
    public ResponseEntity<ProductDeleteResponse> deleteProduct(@PathVariable UUID id) {
        return ResponseEntity.ok(adminDispatchService.deleteProduct(id));
    }

    @PatchMapping("/products/{id}/active")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductResponse> toggleProductActive(
        @PathVariable UUID id,
        @Valid @RequestBody ToggleActiveRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.toggleProductActive(id, request.active()));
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
    @DeleteMapping("/variants/{variantId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteVariant(@PathVariable UUID variantId) {
        adminDispatchService.deleteVariant(variantId);
        return ResponseEntity.noContent().build();
    }

    // --- Pedidos y Reparto (Accesible por Admin y Operador) ---

    @GetMapping("/orders")
    @PreAuthorize("hasAnyRole('ADMIN', 'OPERATOR')")
    public ResponseEntity<List<OrderResponse>> listAllOrders() {
        return ResponseEntity.ok(adminDispatchService.listAllOrders());
    }

    @GetMapping({"/orders/summary", "/dashboard/summary"})
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<OrderSummaryResponse> getOrdersSummary(
        @RequestParam(defaultValue = "ALL") String period,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        return ResponseEntity.ok(adminDispatchService.getOrdersSummary(period, date));
    }

    @PostMapping("/cash-closures")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CashClosureResponse> createCashClosure(
        @Valid @RequestBody(required = false) CreateCashClosureRequest request,
        @AuthenticationPrincipal SecurityUser principal
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(adminDispatchService.createCashClosure(request, principal));
    }

    @GetMapping("/cash-closures")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<CashClosureResponse>> listCashClosures() {
        return ResponseEntity.ok(adminDispatchService.listCashClosures());
    }

    @DeleteMapping("/cash-closures/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> reopenCashClosure(@PathVariable UUID id) {
        adminDispatchService.reopenCashClosure(id);
        return ResponseEntity.noContent().build();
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
    @PreAuthorize("hasAnyRole('ADMIN', 'OPERATOR')")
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

    @PostMapping("/orders/{orderId}/settle-cod")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<OrderResponse> settleCodPayment(@PathVariable UUID orderId) {
        return ResponseEntity.ok(adminDispatchService.settleCodPayment(orderId));
    }

    @PostMapping("/orders/{id}/return")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<OrderResponse> returnOrder(
        @PathVariable UUID id,
        @Valid @RequestBody ReturnOrderRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.returnOrder(id, request));
    }

    @GetMapping("/dispatch-routes")
    @PreAuthorize("hasAnyRole('ADMIN', 'OPERATOR')")
    public ResponseEntity<DispatchRouteResponse> getDispatchRoutes(
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        return ResponseEntity.ok(adminDispatchService.generateDispatchRoutes(from, to));
    }

    // --- Categorías ---

    @GetMapping("/categories")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<CategoryResponse>> listCategories() {
        return ResponseEntity.ok(adminDispatchService.listCategories());
    }

    @PostMapping("/categories")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CategoryResponse> createCategory(@Valid @RequestBody CategoryUpsertRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminDispatchService.createCategory(request));
    }

    @PutMapping("/categories/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CategoryResponse> updateCategory(
        @PathVariable UUID id,
        @Valid @RequestBody CategoryUpsertRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.updateCategory(id, request));
    }

    @DeleteMapping("/categories/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteCategory(@PathVariable UUID id) {
        adminDispatchService.deleteCategory(id);
        return ResponseEntity.noContent().build();
    }

    // --- Cupones Promocionales ---

    @GetMapping("/coupons")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<CouponResponse>> listCoupons() {
        return ResponseEntity.ok(adminDispatchService.listCoupons());
    }

    @PostMapping("/coupons")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CouponResponse> createCoupon(@Valid @RequestBody CouponUpsertRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminDispatchService.createCoupon(request));
    }

    @PutMapping("/coupons/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CouponResponse> updateCoupon(
        @PathVariable UUID id,
        @Valid @RequestBody CouponUpsertRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.updateCoupon(id, request));
    }

    @DeleteMapping("/coupons/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteCoupon(@PathVariable UUID id) {
        adminDispatchService.deleteCoupon(id);
        return ResponseEntity.noContent().build();
    }

// --- Características / Etiquetas de Catálogo ---

    @GetMapping("/tags")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<CatalogTagDto>> listCatalogTags() {
        return ResponseEntity.ok(adminDispatchService.listCatalogTags());
    }

    @PostMapping("/tags")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CatalogTagDto> createCatalogTag(@Valid @RequestBody CatalogTagUpsertRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminDispatchService.createCatalogTag(request));
    }

    @PutMapping("/tags/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CatalogTagDto> updateCatalogTag(
            @PathVariable UUID id,
            @Valid @RequestBody CatalogTagUpsertRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.updateCatalogTag(id, request));
    }

    @DeleteMapping("/tags/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteCatalogTag(@PathVariable UUID id) {
        adminDispatchService.deleteCatalogTag(id);
        return ResponseEntity.noContent().build();
    }


    // --- Usuarios de la Tienda ---

    @GetMapping("/users")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<StoreUserResponse>> listStoreUsers() {
        return ResponseEntity.ok(adminDispatchService.listStoreUsers());
    }

    @PostMapping("/users")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StoreUserResponse> createStoreUser(@Valid @RequestBody CreateStoreUserRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminDispatchService.createStoreUser(request));
    }

    @PatchMapping("/users/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StoreUserResponse> updateStoreUserStatus(
        @PathVariable UUID id,
        @Valid @RequestBody UpdateStoreUserStatusRequest request,
        @AuthenticationPrincipal SecurityUser currentUser
    ) {
        return ResponseEntity.ok(adminDispatchService.updateStoreUserStatus(id, request.enabled(), currentUser));
    }

    // --- Repartidores Registrados ---

    @GetMapping("/drivers")
    @PreAuthorize("hasAnyRole('ADMIN', 'OPERATOR')")
    public ResponseEntity<List<StoreDriverResponse>> listStoreDrivers() {
        return ResponseEntity.ok(adminDispatchService.listStoreDrivers());
    }

    @PostMapping("/drivers")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StoreDriverResponse> createStoreDriver(@Valid @RequestBody CreateStoreDriverRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminDispatchService.createStoreDriver(request));
    }

    @PatchMapping("/drivers/{id}/toggle")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StoreDriverResponse> toggleStoreDriver(@PathVariable UUID id) {
        return ResponseEntity.ok(adminDispatchService.toggleStoreDriver(id));
    }

    // --- Configuración de Tienda ---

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

    @PutMapping("/tenant/settings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StoreSettingsResponse> putTenantSettings(
        @Valid @RequestBody UpdateStoreSettingsRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.updateStoreSettings(request));
    }


    @PatchMapping("/products/{id}/featured")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProductResponse> toggleProductFeatured(
            @PathVariable UUID id,
            @Valid @RequestBody ToggleFeaturedRequest request
    ) {
        return ResponseEntity.ok(adminDispatchService.toggleProductFeatured(id, request.featured()));
    }

}
