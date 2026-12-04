package cl.patitas.ecommerce.service;

public interface WebpayGatewayClient {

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

    WebpayCreateResult create(String buyOrder, String sessionId, int amountClp, String returnUrl);

    WebpayCommitResult commit(String tokenWs);
}
