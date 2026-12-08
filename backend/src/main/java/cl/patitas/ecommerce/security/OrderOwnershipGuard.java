package cl.patitas.ecommerce.security;

import cl.patitas.ecommerce.domain.entity.Order;
import cl.patitas.ecommerce.domain.enums.Role;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

@Component
public class OrderOwnershipGuard {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    public String generateGuestToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String sha256Hex(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return null;
        }
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public void assertCanAccessOrder(Order order, SecurityUser currentUser, String guestOrderCookie) {
        if (currentUser != null && currentUser.getRole() == Role.ROLE_SUPER_ADMIN) {
            return;
        }

        Long activeTenantId = TenantContext.getTenantId();
        if (activeTenantId != null && !activeTenantId.equals(order.getTenantId())) {
            throw new AccessDeniedException("El pedido pertenece a otra tienda.");
        }

        if (currentUser != null && (currentUser.getRole() == Role.ROLE_ADMIN || currentUser.getRole() == Role.ROLE_OPERATOR)) {
            if (!currentUser.getTenantId().equals(order.getTenantId())) {
                throw new AccessDeniedException("No tienes permiso para acceder a pedidos de otra tienda.");
            }
            return;
        }

        if (order.getUser() != null) {
            if (currentUser == null || !order.getUser().getId().equals(currentUser.getId())) {
                throw new AccessDeniedException("No tienes permiso para acceder a este pedido.");
            }
            return;
        }

        String expectedHash = order.getGuestAccessTokenHash();
        if (expectedHash == null || guestOrderCookie == null || guestOrderCookie.isBlank()) {
            throw new AccessDeniedException("No tienes autorización para consultar este pedido.");
        }
        String providedHash = sha256Hex(guestOrderCookie);
        boolean matches = MessageDigest.isEqual(
            expectedHash.getBytes(StandardCharsets.UTF_8),
            providedHash.getBytes(StandardCharsets.UTF_8)
        );
        if (!matches) {
            throw new AccessDeniedException("No tienes autorización para consultar este pedido.");
        }
    }
}
