package cl.patitas.ecommerce.security;

import cl.patitas.ecommerce.config.JwtProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {

    public static final String TOKEN_TYPE_ACCESS = "access";
    public static final String TOKEN_TYPE_REFRESH = "refresh";
    private static final int MIN_HS512_KEY_BYTES = 64;

    private final JwtProperties jwtProperties;
    private final TokenBlacklistService tokenBlacklistService;
    private final SecretKey signingKey;

    public JwtService(JwtProperties jwtProperties, TokenBlacklistService tokenBlacklistService) {
        this.jwtProperties = jwtProperties;
        this.tokenBlacklistService = tokenBlacklistService;
        if (jwtProperties.secret() == null || jwtProperties.secret().isBlank()) {
            throw new IllegalStateException("JWT_SECRET es obligatorio y no puede estar vacío.");
        }
        byte[] keyBytes = jwtProperties.secret().getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < MIN_HS512_KEY_BYTES) {
            throw new IllegalStateException(
                "JWT_SECRET debe tener al menos 64 bytes (512 bits) para firmar con HS512."
            );
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
    }

    public String generateAccessToken(SecurityUser user) {
        Instant now = resolveIssuedInstant(user.getPasswordChangedAt());
        Instant expiry = now.plusMillis(jwtProperties.accessExpirationMs());

        return Jwts.builder()
            .id(UUID.randomUUID().toString())
            .issuer(jwtProperties.issuer())
            .audience().add(jwtProperties.audience()).and()
            .subject(user.getUsername())
            .claim("typ", TOKEN_TYPE_ACCESS)
            .claim("uid", user.getId().toString())
            .claim("tenantId", user.getTenantId())
            .claim("role", user.getRole().name())
            .claim("fullName", user.getFullName())
            .claim("iatMs", now.toEpochMilli())
            .issuedAt(Date.from(now))
            .expiration(Date.from(expiry))
            .signWith(signingKey, Jwts.SIG.HS512)
            .compact();
    }

    public String generateRefreshToken(SecurityUser user) {
        Instant now = resolveIssuedInstant(user.getPasswordChangedAt());
        Instant expiry = now.plusMillis(jwtProperties.refreshExpirationMs());

        return Jwts.builder()
            .id(UUID.randomUUID().toString())
            .issuer(jwtProperties.issuer())
            .audience().add(jwtProperties.audience()).and()
            .subject(user.getUsername())
            .claim("typ", TOKEN_TYPE_REFRESH)
            .claim("uid", user.getId().toString())
            .claim("tenantId", user.getTenantId())
            .claim("role", user.getRole().name())
            .claim("iatMs", now.toEpochMilli())
            .issuedAt(Date.from(now))
            .expiration(Date.from(expiry))
            .signWith(signingKey, Jwts.SIG.HS512)
            .compact();
    }

    public boolean isIssuedBeforePasswordChange(Claims claims, OffsetDateTime passwordChangedAt) {
        if (passwordChangedAt == null) {
            return false;
        }
        Number iatMsNum = claims.get("iatMs", Number.class);
        long issuedMs = iatMsNum != null
            ? iatMsNum.longValue()
            : (claims.getIssuedAt() != null ? claims.getIssuedAt().getTime() : 0L);
        return issuedMs <= passwordChangedAt.toInstant().toEpochMilli();
    }

    private Instant resolveIssuedInstant(OffsetDateTime passwordChangedAt) {
        Instant now = Instant.now();
        if (passwordChangedAt != null) {
            Instant minIat = passwordChangedAt.toInstant().plusMillis(1);
            if (now.isBefore(minIat)) {
                return minIat;
            }
        }
        return now;
    }

    public Claims parseAndValidate(String token, String expectedType) {
        Claims claims = Jwts.parser()
            .verifyWith(signingKey)
            .requireIssuer(jwtProperties.issuer())
            .requireAudience(jwtProperties.audience())
            .build()
            .parseSignedClaims(token)
            .getPayload();

        String typ = claims.get("typ", String.class);
        if (!expectedType.equals(typ)) {
            throw new JwtException("Tipo de token inválido.");
        }

        String jti = claims.getId();
        if (tokenBlacklistService.isRevoked(jti)) {
            throw new JwtException("El token fue revocado.");
        }

        return claims;
    }

    public void revokeToken(String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        try {
            Claims claims = Jwts.parser()
                .verifyWith(signingKey)
                .requireIssuer(jwtProperties.issuer())
                .requireAudience(jwtProperties.audience())
                .build()
                .parseSignedClaims(token)
                .getPayload();

            Instant exp = claims.getExpiration() != null
                ? claims.getExpiration().toInstant()
                : Instant.now().plusMillis(jwtProperties.refreshExpirationMs());
            tokenBlacklistService.revoke(claims.getId(), exp);
        } catch (JwtException ignored) {
            // Token already expired or malformed
        }
    }

    public long getAccessExpirationMs() {
        return jwtProperties.accessExpirationMs();
    }

    public long getRefreshExpirationMs() {
        return jwtProperties.refreshExpirationMs();
    }
}
