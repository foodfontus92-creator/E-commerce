package cl.patitas.ecommerce.dto;

import cl.patitas.ecommerce.domain.enums.OrderStatus;
import cl.patitas.ecommerce.domain.enums.PaymentMethod;
import cl.patitas.ecommerce.domain.enums.PaymentStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.UUID;

public final class PaymentDtos {
    private PaymentDtos() {}

    public record WebpayInitRequest(
        @NotNull(message = "El orderId es obligatorio.")
        UUID orderId
    ) {}

    public record WebpayInitResponse(
        UUID orderId,
        String orderNumber,
        String url,
        String tokenWs
    ) {}

    public record WebpayCommitRequest(
        String tokenWs,
        String tbkToken,
        String tbkOrdenCompra,
        String tbkIdSesion
    ) {}

    public record WebpayCommitResponse(
        UUID orderId,
        String orderNumber,
        boolean approved,
        PaymentStatus paymentStatus,
        OrderStatus orderStatus,
        Integer amountClp,
        String authorizationCode,
        String paymentTypeCode,
        Integer installmentsNumber,
        String cardNumber,
        OffsetDateTime transactionDate,
        String message
    ) {}

    public record BankDetailsResponse(
        String bankName,
        String accountType,
        String accountNumber,
        String accountHolder,
        String accountRut,
        String accountEmail
    ) {}

    public record TransferReceiptRequest(
        @NotBlank(message = "Debes ingresar el enlace o referencia del comprobante.")
        @Size(max = 500)
        String transferReceiptUrl
    ) {}

    public record WalletInitRequest(
        @NotNull(message = "El orderId es obligatorio.")
        UUID orderId,

        @NotBlank(message = "El proveedor de billetera es obligatorio.")
        String walletProvider
    ) {}

    public record WalletInitResponse(
        UUID orderId,
        String orderNumber,
        String walletProvider,
        Integer amountClp,
        PaymentMethod paymentMethod,
        String checkoutReference
    ) {}

    public record WalletConfirmRequest(
        @NotNull(message = "El orderId es obligatorio.")
        UUID orderId,

        @NotBlank(message = "La referencia de pago es obligatoria.")
        String checkoutReference,

        boolean approved
    ) {}
}
