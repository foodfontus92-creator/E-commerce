package cl.patitas.ecommerce.security;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class TokenBlacklistService {

    private final Map<String, Instant> revokedTokens = new ConcurrentHashMap<>();

    public void revoke(String jti, Instant expiresAt) {
        if (jti == null || jti.isBlank()) {
            return;
        }
        cleanupExpired();
        Instant effectiveExpiry = expiresAt != null ? expiresAt : Instant.now().plusSeconds(3600);
        revokedTokens.put(jti, effectiveExpiry);
    }

    public boolean isRevoked(String jti) {
        if (jti == null || jti.isBlank()) {
            return true;
        }
        Instant expiry = revokedTokens.get(jti);
        if (expiry == null) {
            return false;
        }
        if (expiry.isBefore(Instant.now())) {
            revokedTokens.remove(jti);
            return false;
        }
        return true;
    }

    public void clear() {
        revokedTokens.clear();
    }

    private void cleanupExpired() {
        Instant now = Instant.now();
        if (revokedTokens.size() > 1000) {
            revokedTokens.entrySet().removeIf(entry -> entry.getValue().isBefore(now));
        }
    }
}
