package cl.patitas.ecommerce.security;

import cl.patitas.ecommerce.domain.entity.User;
import cl.patitas.ecommerce.domain.enums.Role;
import cl.patitas.ecommerce.repository.UserRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    public CustomUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        Long tenantId = TenantContext.requireTenantId();
        User user = userRepository.findByTenantIdAndEmailIgnoreCase(tenantId, email)
            .or(() -> userRepository.findFirstByEmailIgnoreCaseAndRole(email, Role.ROLE_SUPER_ADMIN))
            .orElseThrow(() -> new UsernameNotFoundException("Usuario no encontrado: " + email));
        return new SecurityUser(user);
    }
}
