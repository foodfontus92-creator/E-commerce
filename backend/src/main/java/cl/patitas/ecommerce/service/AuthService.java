package cl.patitas.ecommerce.service;

import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.dto.AuthDtos.*;
import cl.patitas.ecommerce.exception.BusinessValidationException;
import cl.patitas.ecommerce.exception.ResourceNotFoundException;
import cl.patitas.ecommerce.repository.UserRepository;
import cl.patitas.ecommerce.security.InputSanitizer;
import cl.patitas.ecommerce.security.JwtService;
import cl.patitas.ecommerce.security.SecurityUser;
import cl.patitas.ecommerce.security.TenantContext;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class AuthService {

    public record IssuedSession(
        AuthSessionResponse session,
        String accessToken,
        String refreshToken
    ) {}

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final InputSanitizer inputSanitizer;
    private final DtoMapper dtoMapper;

    public AuthService(
        UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        AuthenticationManager authenticationManager,
        JwtService jwtService,
        InputSanitizer inputSanitizer,
        DtoMapper dtoMapper
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.inputSanitizer = inputSanitizer;
        this.dtoMapper = dtoMapper;
    }

    @Transactional
    public IssuedSession register(RegisterRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByTenantIdAndEmailIgnoreCase(tenantId, normalizedEmail)) {
            throw new BusinessValidationException("Ya existe una cuenta registrada con ese correo electrónico en esta tienda.");
        }

        User user = new User();
        user.setTenantId(tenantId);
        user.setFullName(inputSanitizer.sanitizePlainText(request.fullName()));
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setPhoneWhatsapp(request.phoneWhatsapp().trim());
        user.setRole(Role.ROLE_CUSTOMER);
        user.setAddress(request.address() != null ? inputSanitizer.sanitizePlainText(request.address()) : null);
        user.setCommune(request.commune() != null ? inputSanitizer.sanitizePlainText(request.commune()) : null);

        User saved = userRepository.save(user);
        return issueSessionForUser(saved);
    }

    public IssuedSession login(LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        var auth = authenticationManager.authenticate(
            new UsernamePasswordAuthenticationToken(normalizedEmail, request.password())
        );

        SecurityUser securityUser = (SecurityUser) auth.getPrincipal();
        User user = userRepository.findById(securityUser.getId())
            .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado."));
        return issueSessionForUser(user);
    }

    @Transactional(readOnly = true)
    public IssuedSession refreshSession(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new BadCredentialsException("Refresh token ausente.");
        }
        try {
            Claims claims = jwtService.parseAndValidate(refreshToken, JwtService.TOKEN_TYPE_REFRESH);
            String email = claims.getSubject();
            String role = claims.get("role", String.class);
            Number tenantNum = claims.get("tenantId", Number.class);
            Long tokenTenantId = tenantNum != null ? tenantNum.longValue() : null;
            Long activeTenantId = TenantContext.requireTenantId();

            boolean isSuperAdmin = Role.ROLE_SUPER_ADMIN.name().equals(role);
            if (!isSuperAdmin && (tokenTenantId == null || !tokenTenantId.equals(activeTenantId))) {
                throw new BadCredentialsException("El refresh token no pertenece a esta tienda.");
            }

            User user = (isSuperAdmin
                ? userRepository.findFirstByEmailIgnoreCaseAndRole(email, Role.ROLE_SUPER_ADMIN)
                : userRepository.findByTenantIdAndEmailIgnoreCase(activeTenantId, email))
                .orElseThrow(() -> new BadCredentialsException("Usuario inválido."));

            jwtService.revokeToken(refreshToken);
            return issueSessionForUser(user);
        } catch (JwtException ex) {
            throw new BadCredentialsException("Sesión expirada o inválida.");
        }
    }

    public void logout(String accessToken, String refreshToken) {
        jwtService.revokeToken(accessToken);
        jwtService.revokeToken(refreshToken);
    }

    @Transactional(readOnly = true)
    public UserProfileResponse getProfile(UUID userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado."));
        return dtoMapper.toUserProfile(user);
    }

    @Transactional
    public UserProfileResponse updateProfile(UUID userId, UpdateProfileRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        User user = userRepository.findByIdAndTenantId(userId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado en esta tienda."));

        user.setFullName(inputSanitizer.sanitizePlainText(request.fullName()));
        user.setPhoneWhatsapp(request.phoneWhatsapp().trim());
        user.setAddress(
            request.address() != null && !request.address().isBlank()
                ? inputSanitizer.sanitizePlainText(request.address())
                : null
        );
        user.setCommune(
            request.commune() != null && !request.commune().isBlank()
                ? inputSanitizer.sanitizePlainText(request.commune())
                : null
        );
        return dtoMapper.toUserProfile(userRepository.save(user));
    }

    @Transactional
    public PasswordChangedResponse changePassword(UUID userId, ChangePasswordRequest request) {
        Long tenantId = TenantContext.requireTenantId();
        User user = userRepository.findByIdAndTenantId(userId, tenantId)
            .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado en esta tienda."));

        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BusinessValidationException("La contraseña actual ingresada es incorrecta.");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        return new PasswordChangedResponse("Tu contraseña ha sido actualizada correctamente.");
    }

    private IssuedSession issueSessionForUser(User user) {
        SecurityUser securityUser = new SecurityUser(user);
        String accessToken = jwtService.generateAccessToken(securityUser);
        String refreshToken = jwtService.generateRefreshToken(securityUser);
        AuthSessionResponse response = new AuthSessionResponse(
            dtoMapper.toUserProfile(user),
            jwtService.getAccessExpirationMs()
        );
        return new IssuedSession(response, accessToken, refreshToken);
    }
}
