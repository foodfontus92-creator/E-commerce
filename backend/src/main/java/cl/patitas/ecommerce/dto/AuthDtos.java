package cl.patitas.ecommerce.dto;

import cl.patitas.ecommerce.domain.enums.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public final class AuthDtos {
    private AuthDtos() {}

    public record RegisterRequest(
        @NotBlank(message = "El nombre completo es obligatorio.")
        @Size(max = 150)
        String fullName,

        @NotBlank(message = "El correo electrónico es obligatorio.")
        @Email(message = "El formato de correo electrónico no es válido.")
        String email,

        @NotBlank(message = "La contraseña es obligatoria.")
        @Pattern(
            regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).{10,100}$",
            message = "La contraseña debe tener al menos 10 caracteres, incluir mayúscula, minúscula, número y símbolo."
        )
        String password,

        @NotBlank(message = "El número de WhatsApp es obligatorio.")
        @Pattern(regexp = "^\\+569\\d{8}$", message = "El WhatsApp debe tener formato chileno +569XXXXXXXX.")
        String phoneWhatsapp,

        @Size(max = 255)
        String address,

        @Size(max = 100)
        String commune
    ) {}

    public record LoginRequest(
        @NotBlank(message = "El correo es obligatorio.")
        @Email(message = "Formato de correo inválido.")
        String email,

        @NotBlank(message = "La contraseña es obligatoria.")
        String password
    ) {}

    public record UserProfileResponse(
        UUID id,
        String fullName,
        String email,
        String phoneWhatsapp,
        Role role,
        String address,
        String commune
    ) {}

    public record AuthSessionResponse(
        UserProfileResponse user,
        long accessExpiresInMs
    ) {}

    public record UpdateProfileRequest(
        @NotBlank(message = "El nombre completo es obligatorio.")
        @Size(max = 150)
        String fullName,

        @NotBlank(message = "El WhatsApp es obligatorio.")
        @Pattern(regexp = "^\\+569\\d{8}$", message = "El WhatsApp debe tener formato chileno +569XXXXXXXX.")
        String phoneWhatsapp,

        @Size(max = 255)
        String address,

        @Size(max = 100)
        String commune
    ) {}

    public record ChangePasswordRequest(
        @NotBlank(message = "La contraseña actual es obligatoria.")
        String currentPassword,

        @NotBlank(message = "La nueva contraseña es obligatoria.")
        @Pattern(
            regexp = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).{10,100}$",
            message = "La nueva contraseña debe tener al menos 10 caracteres, incluir mayúscula, minúscula, número y símbolo."
        )
        String newPassword
    ) {}

    public record PasswordChangedResponse(
        String message
    ) {}
}
