package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.config.WebpayProperties;
import cl.patitas.ecommerce.exception.PaymentProcessingException;
import cl.transbank.webpay.common.WebpayOptions;
import cl.transbank.webpay.webpayplus.WebpayPlus;
import cl.transbank.webpay.webpayplus.responses.WebpayPlusTransactionCommitResponse;
import cl.transbank.webpay.webpayplus.responses.WebpayPlusTransactionCreateResponse;
import org.springframework.stereotype.Component;

@Component
public class TransbankWebpayGatewayClient implements WebpayGatewayClient {

    private final WebpayProperties webpayProperties;

    public TransbankWebpayGatewayClient(WebpayProperties webpayProperties) {
        this.webpayProperties = webpayProperties;
    }

    @Override
    public WebpayCreateResult create(
        String buyOrder,
        String sessionId,
        int amountClp,
        String returnUrl,
        WebpayCredentials credentials
    ) {
        try {
            WebpayPlus.Transaction tx = buildTransaction(credentials);
            WebpayPlusTransactionCreateResponse response = tx.create(buyOrder, sessionId, amountClp, returnUrl);
            return new WebpayCreateResult(response.getToken(), response.getUrl());
        } catch (Exception ex) {
            throw new PaymentProcessingException("Error al iniciar transacción en Transbank Webpay Plus: " + ex.getMessage(), ex);
        }
    }

    @Override
    public WebpayCommitResult commit(String tokenWs, WebpayCredentials credentials) {
        try {
            WebpayPlus.Transaction tx = buildTransaction(credentials);
            WebpayPlusTransactionCommitResponse response = tx.commit(tokenWs);
            boolean approved = response.getResponseCode() == 0
                && "AUTHORIZED".equalsIgnoreCase(response.getStatus());
            String cardNumber = response.getCardDetail() != null
                ? response.getCardDetail().getCardNumber()
                : null;

            return new WebpayCommitResult(
                approved,
                response.getStatus(),
                response.getResponseCode(),
                response.getBuyOrder(),
                response.getSessionId(),
                response.getAmount(),
                response.getAuthorizationCode(),
                response.getPaymentTypeCode(),
                response.getInstallmentsNumber(),
                cardNumber,
                response.getTransactionDate()
            );
        } catch (Exception ex) {
            throw new PaymentProcessingException("Error al confirmar transacción en Transbank Webpay Plus: " + ex.getMessage(), ex);
        }
    }

    private WebpayPlus.Transaction buildTransaction(WebpayCredentials credentials) {
        String commerceCode = credentials != null && credentials.commerceCode() != null && !credentials.commerceCode().isBlank()
            ? credentials.commerceCode()
            : webpayProperties.commerceCode();
        String apiKey = credentials != null && credentials.apiKey() != null && !credentials.apiKey().isBlank()
            ? credentials.apiKey()
            : webpayProperties.apiKey();
        var integrationType = credentials != null && credentials.integrationType() != null
            ? credentials.integrationType()
            : webpayProperties.integrationType();

        WebpayOptions options = new WebpayOptions(commerceCode, apiKey, integrationType);
        return new WebpayPlus.Transaction(options);
    }
}
