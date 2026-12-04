package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.OrderDtos.OrderResponse;
import cl.patitas.ecommerce.dto.PaymentDtos.*;
import cl.patitas.ecommerce.security.AuthCookieService;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.service.PaymentService;
import cl.patitas.ecommerce.service.ReceiptStorageService.LoadedReceipt;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {

    private final PaymentService paymentService;
    private final AuthCookieService authCookieService;
    private final String frontendUrl;

    public PaymentController(
        PaymentService paymentService,
        AuthCookieService authCookieService,
        @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl
    ) {
        this.paymentService = paymentService;
        this.authCookieService = authCookieService;
        this.frontendUrl = frontendUrl;
    }

    @PostMapping("/webpay/init")
    public ResponseEntity<WebpayInitResponse> initWebpay(
        @Valid @RequestBody WebpayInitRequest request,
        @AuthenticationPrincipal SecurityUser currentUser,
        HttpServletRequest httpRequest
    ) {
        String guestCookie = authCookieService.extractCookieValue(httpRequest, AuthCookieService.GUEST_ORDER_COOKIE_NAME);
        return ResponseEntity.ok(paymentService.initWebpay(request.orderId(), currentUser, guestCookie));
    }

    @PostMapping("/webpay/commit")
    public ResponseEntity<WebpayCommitResponse> commitWebpay(@RequestBody WebpayCommitRequest request) {
        return ResponseEntity.ok(paymentService.commitWebpay(request));
    }

    @RequestMapping(value = "/webpay/return", method = {RequestMethod.GET, RequestMethod.POST})
    public ResponseEntity<Void> webpayReturnBridge(
        @RequestParam(name = "token_ws", required = false) String tokenWs,
        @RequestParam(name = "TBK_TOKEN", required = false) String tbkToken,
        @RequestParam(name = "TBK_ORDEN_COMPRA", required = false) String tbkOrdenCompra,
        @RequestParam(name = "TBK_ID_SESION", required = false) String tbkIdSesion
    ) {
        UriComponentsBuilder builder = UriComponentsBuilder.fromUriString(frontendUrl + "/checkout/webpay-return");
        if (tokenWs != null && !tokenWs.isBlank()) {
            builder.queryParam("token_ws", tokenWs);
        }
        if (tbkToken != null && !tbkToken.isBlank()) {
            builder.queryParam("TBK_TOKEN", tbkToken);
        }
        if (tbkOrdenCompra != null && !tbkOrdenCompra.isBlank()) {
            builder.queryParam("TBK_ORDEN_COMPRA", tbkOrdenCompra);
        }
        if (tbkIdSesion != null && !tbkIdSesion.isBlank()) {
            builder.queryParam("TBK_ID_SESION", tbkIdSesion);
        }

        URI redirectUri = builder.build(true).toUri();
        return ResponseEntity.status(HttpStatus.FOUND)
            .header(HttpHeaders.LOCATION, redirectUri.toString())
            .build();
    }

    @GetMapping("/bank-details")
    public ResponseEntity<BankDetailsResponse> getBankDetails() {
        return ResponseEntity.ok(paymentService.getBankDetails());
    }

    @PostMapping("/transfer/{orderId}/receipt")
    public ResponseEntity<OrderResponse> submitTransferReceipt(
        @PathVariable UUID orderId,
        @Valid @RequestBody TransferReceiptRequest request,
        @AuthenticationPrincipal SecurityUser currentUser,
        HttpServletRequest httpRequest
    ) {
        String guestCookie = authCookieService.extractCookieValue(httpRequest, AuthCookieService.GUEST_ORDER_COOKIE_NAME);
        return ResponseEntity.ok(paymentService.submitTransferReceipt(orderId, request, currentUser, guestCookie));
    }

    @PostMapping(value = "/transfer/{orderId}/receipt-file", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<OrderResponse> uploadTransferReceiptFile(
        @PathVariable UUID orderId,
        @RequestPart("file") MultipartFile file,
        @AuthenticationPrincipal SecurityUser currentUser,
        HttpServletRequest httpRequest
    ) {
        String guestCookie = authCookieService.extractCookieValue(httpRequest, AuthCookieService.GUEST_ORDER_COOKIE_NAME);
        return ResponseEntity.ok(paymentService.uploadTransferReceiptFile(orderId, file, currentUser, guestCookie));
    }

    @GetMapping("/transfer/{orderId}/receipt-file")
    public ResponseEntity<Resource> downloadTransferReceiptFile(
        @PathVariable UUID orderId,
        @AuthenticationPrincipal SecurityUser currentUser,
        HttpServletRequest httpRequest
    ) {
        String guestCookie = authCookieService.extractCookieValue(httpRequest, AuthCookieService.GUEST_ORDER_COOKIE_NAME);
        LoadedReceipt loaded = paymentService.downloadTransferReceiptFile(orderId, currentUser, guestCookie);
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_TYPE, loaded.contentType())
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(loaded.fileName()).build().toString())
            .header("X-Content-Type-Options", "nosniff")
            .body(loaded.resource());
    }

    @PostMapping("/wallet/init")
    public ResponseEntity<WalletInitResponse> initWallet(
        @Valid @RequestBody WalletInitRequest request,
        @AuthenticationPrincipal SecurityUser currentUser,
        HttpServletRequest httpRequest
    ) {
        String guestCookie = authCookieService.extractCookieValue(httpRequest, AuthCookieService.GUEST_ORDER_COOKIE_NAME);
        return ResponseEntity.ok(paymentService.initDigitalWallet(request, currentUser, guestCookie));
    }

    @PostMapping("/wallet/confirm")
    public ResponseEntity<OrderResponse> confirmWallet(
        @Valid @RequestBody WalletConfirmRequest request,
        @AuthenticationPrincipal SecurityUser currentUser,
        HttpServletRequest httpRequest
    ) {
        String guestCookie = authCookieService.extractCookieValue(httpRequest, AuthCookieService.GUEST_ORDER_COOKIE_NAME);
        return ResponseEntity.ok(paymentService.confirmDigitalWallet(request, currentUser, guestCookie));
    }
}
