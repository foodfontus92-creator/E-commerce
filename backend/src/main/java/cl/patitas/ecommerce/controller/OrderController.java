package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.OrderDtos.CartValidationResponse;
import cl.patitas.ecommerce.dto.OrderDtos.CreateOrderRequest;
import cl.patitas.ecommerce.dto.OrderDtos.OrderResponse;
import cl.patitas.ecommerce.dto.OrderDtos.PublicOrderTrackingResponse;
import cl.patitas.ecommerce.dto.OrderDtos.ValidateCartRequest;
import cl.patitas.ecommerce.security.AuthCookieService;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.service.OrderService;
import cl.patitas.ecommerce.service.OrderService.CreatedOrderResult;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/orders")
public class OrderController {

    private final OrderService orderService;
    private final AuthCookieService authCookieService;

    public OrderController(OrderService orderService, AuthCookieService authCookieService) {
        this.orderService = orderService;
        this.authCookieService = authCookieService;
    }

    @PostMapping("/cart/validate")
    public ResponseEntity<CartValidationResponse> validateCart(@Valid @RequestBody ValidateCartRequest request) {
        return ResponseEntity.ok(orderService.validateCart(request));
    }

    @PostMapping
    public ResponseEntity<OrderResponse> createOrder(
        @Valid @RequestBody CreateOrderRequest request,
        @AuthenticationPrincipal SecurityUser currentUser
    ) {
        CreatedOrderResult result = orderService.createOrder(request, currentUser);
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(HttpStatus.CREATED);
        if (result.guestAccessToken() != null) {
            builder.header(
                HttpHeaders.SET_COOKIE,
                authCookieService.buildGuestOrderCookie(result.guestAccessToken()).toString()
            );
        }
        return builder.body(result.order());
    }

    @GetMapping("/my-orders")
    public ResponseEntity<List<OrderResponse>> myOrders(@AuthenticationPrincipal SecurityUser currentUser) {
        return ResponseEntity.ok(orderService.getMyOrders(currentUser.getId()));
    }

    @GetMapping("/{orderNumber}")
    public ResponseEntity<OrderResponse> getByOrderNumber(
        @PathVariable String orderNumber,
        @AuthenticationPrincipal SecurityUser currentUser,
        HttpServletRequest request
    ) {
        String guestCookie = authCookieService.extractCookieValue(request, AuthCookieService.GUEST_ORDER_COOKIE_NAME);
        return ResponseEntity.ok(orderService.getByOrderNumber(orderNumber, currentUser, guestCookie));
    }

    @GetMapping("/track/{orderNumber}")
    public ResponseEntity<PublicOrderTrackingResponse> getPublicTracking(
        @PathVariable String orderNumber,
        @RequestParam(required = false) String token,
        @AuthenticationPrincipal SecurityUser currentUser
    ) {
        return ResponseEntity.ok(orderService.getPublicTracking(orderNumber, token, currentUser));
    }
}
