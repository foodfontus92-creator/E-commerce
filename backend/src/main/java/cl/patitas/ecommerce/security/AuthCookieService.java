package cl.patitas.ecommerce.security;

import cl.patitas.ecommerce.config.CookieProperties;
import cl.patitas.ecommerce.config.JwtProperties;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;

import java.time.Duration;

@Service
public class AuthCookieService {

    public static final String ACCESS_COOKIE_NAME = "patitas_access_token";
    public static final String REFRESH_COOKIE_NAME = "patitas_refresh_token";
    public static final String GUEST_ORDER_COOKIE_NAME = "patitas_guest_order";

    private final CookieProperties cookieProperties;
    private final JwtProperties jwtProperties;

    public AuthCookieService(CookieProperties cookieProperties, JwtProperties jwtProperties) {
        this.cookieProperties = cookieProperties;
        this.jwtProperties = jwtProperties;
    }

    public ResponseCookie buildAccessCookie(String accessToken) {
        return ResponseCookie.from(ACCESS_COOKIE_NAME, accessToken)
            .httpOnly(true)
            .secure(cookieProperties.secure())
            .sameSite(cookieProperties.sameSite())
            .path("/api")
            .maxAge(Duration.ofMillis(jwtProperties.accessExpirationMs()))
            .build();
    }

    public ResponseCookie buildRefreshCookie(String refreshToken) {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, refreshToken)
            .httpOnly(true)
            .secure(cookieProperties.secure())
            .sameSite(cookieProperties.sameSite())
            .path("/api/v1/auth")
            .maxAge(Duration.ofMillis(jwtProperties.refreshExpirationMs()))
            .build();
    }

    public ResponseCookie buildGuestOrderCookie(String guestToken) {
        return ResponseCookie.from(GUEST_ORDER_COOKIE_NAME, guestToken)
            .httpOnly(true)
            .secure(cookieProperties.secure())
            .sameSite(cookieProperties.sameSite())
            .path("/api")
            .maxAge(Duration.ofHours(24))
            .build();
    }

    public ResponseCookie clearAccessCookie() {
        return ResponseCookie.from(ACCESS_COOKIE_NAME, "")
            .httpOnly(true)
            .secure(cookieProperties.secure())
            .sameSite(cookieProperties.sameSite())
            .path("/api")
            .maxAge(0)
            .build();
    }

    public ResponseCookie clearRefreshCookie() {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, "")
            .httpOnly(true)
            .secure(cookieProperties.secure())
            .sameSite(cookieProperties.sameSite())
            .path("/api/v1/auth")
            .maxAge(0)
            .build();
    }

    public String extractCookieValue(HttpServletRequest request, String cookieName) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (cookieName.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }
}
