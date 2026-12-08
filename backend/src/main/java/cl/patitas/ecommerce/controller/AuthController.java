package cl.patitas.ecommerce.controller;

import cl.patitas.ecommerce.dto.AuthDtos.*;
import cl.patitas.ecommerce.security.AuthCookieService;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.service.AuthService;
import cl.patitas.ecommerce.service.AuthService.IssuedPasswordChange;
import cl.patitas.ecommerce.service.AuthService.IssuedSession;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final AuthCookieService authCookieService;

    public AuthController(AuthService authService, AuthCookieService authCookieService) {
        this.authService = authService;
        this.authCookieService = authCookieService;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthSessionResponse> register(@Valid @RequestBody RegisterRequest request) {
        IssuedSession issued = authService.register(request);
        return buildSessionResponse(HttpStatus.CREATED, issued);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthSessionResponse> login(@Valid @RequestBody LoginRequest request) {
        IssuedSession issued = authService.login(request);
        return buildSessionResponse(HttpStatus.OK, issued);
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthSessionResponse> refresh(HttpServletRequest request) {
        String refreshToken = authCookieService.extractCookieValue(request, AuthCookieService.REFRESH_COOKIE_NAME);
        IssuedSession issued = authService.refreshSession(refreshToken);
        return buildSessionResponse(HttpStatus.OK, issued);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        String accessToken = authCookieService.extractCookieValue(request, AuthCookieService.ACCESS_COOKIE_NAME);
        String refreshToken = authCookieService.extractCookieValue(request, AuthCookieService.REFRESH_COOKIE_NAME);
        authService.logout(accessToken, refreshToken);

        return ResponseEntity.noContent()
            .header(HttpHeaders.SET_COOKIE, authCookieService.clearAccessCookie().toString())
            .header(HttpHeaders.SET_COOKIE, authCookieService.clearRefreshCookie().toString())
            .build();
    }

    @GetMapping("/me")
    public ResponseEntity<UserProfileResponse> me(@AuthenticationPrincipal SecurityUser currentUser) {
        return ResponseEntity.ok(authService.getProfile(currentUser.getId()));
    }

    @PatchMapping("/profile")
    public ResponseEntity<UserProfileResponse> updateProfile(
        @AuthenticationPrincipal SecurityUser currentUser,
        @Valid @RequestBody UpdateProfileRequest request
    ) {
        return ResponseEntity.ok(authService.updateProfile(currentUser.getId(), request));
    }

    @PatchMapping("/password")
    public ResponseEntity<PasswordChangedResponse> changePassword(
        @AuthenticationPrincipal SecurityUser currentUser,
        @Valid @RequestBody ChangePasswordRequest request
    ) {
        IssuedPasswordChange result = authService.changePasswordWithSession(currentUser.getId(), request);
        return ResponseEntity.ok()
            .header(HttpHeaders.SET_COOKIE, authCookieService.buildAccessCookie(result.session().accessToken()).toString())
            .header(HttpHeaders.SET_COOKIE, authCookieService.buildRefreshCookie(result.session().refreshToken()).toString())
            .body(result.response());
    }

    private ResponseEntity<AuthSessionResponse> buildSessionResponse(HttpStatus status, IssuedSession issued) {
        return ResponseEntity.status(status)
            .header(HttpHeaders.SET_COOKIE, authCookieService.buildAccessCookie(issued.accessToken()).toString())
            .header(HttpHeaders.SET_COOKIE, authCookieService.buildRefreshCookie(issued.refreshToken()).toString())
            .body(issued.session());
    }
}
