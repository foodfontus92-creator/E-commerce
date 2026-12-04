package cl.patitas.ecommerce.service;

import cl.transbank.common.IntegrationType;

public interface WebpayGatewayClient {

    record WebpayCredentials(
        String commerceCode,
        String apiKey,
        IntegrationType integrationType
    ) {}

    record WebpayCreateResult(String token, String url) {}

    record WebpayCommitResult(
        boolean approved,
        String status,
        int responseCode,
        String buyOrder,
        String sessionId,
        double amount,
        String authorizationCode,
        String paymentTypeCode,
        int installmentsNumber,
        String cardNumber,
        String transactionDate
    ) {}

    WebpayCreateResult create(
        String buyOrder,
        String sessionId,
        int amountClp,
        String returnUrl,
        WebpayCredentials credentials
    );

    WebpayCommitResult commit(String tokenWs, WebpayCredentials credentials);
}
